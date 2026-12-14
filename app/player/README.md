# Project Context: AHX Web Player & Catalog

## 1. Tech Stack & Runtime

- **Runtime & Package Manager:** Bun (`bun:sqlite`, `Bun.Archive`, `node:zlib`)
- **Frontend Framework:** React 19 + TanStack Router / TanStack Start
- **Data Grid:** TanStack Table v9 (modular API with `useTable`, `features`, `createColumnHelper`, and `table.FlexRender`)
- **UI & Styling:** Tailwind CSS + shadcn/ui (`Table`, `Button`, custom `AudioPlayer` primitives) + `lucide-react`
- **Database & ORM:** SQLite (`./AHX.compact.sqlite`) + Drizzle ORM (`drizzle-orm/bun-sqlite`)
- **Audio Engine:** Custom TypeScript port of the AHX (Abyss' Highest eXperience) synthesizer running on Web Audio API (`AudioContext` + `ScriptProcessorNode`)

---

## 2. Directory Structure

```text
├── AHX.compact.sqlite                 # Production SQLite DB (~1.9 MB, Brotli-compressed blobs)
├── drizzle.config.ts                  # Drizzle Kit configuration
├── scripts/
│   └── build-ahx-db.ts                # Builds AHX.compact.sqlite from ./src/AHX.tar.gz
└── src/
    ├── AHX.tar.gz                     # Source archive (structure: AHX/<Artist>/<Song>.ahx)
    ├── db/
    │   ├── index.ts                   # Readonly bun:sqlite + drizzle instance
    │   ├── schema.ts                  # PascalCase Songs table definition & types
    │   └── queries.ts                 # Metadata queries (excluding Data blob) & Brotli decompression
    ├── features/songs/
    │   ├── columns.tsx                # TanStack Table v9 column definitions + formatters
    │   ├── context.tsx                # SongProvider & useSongContext (playback & fetch state)
    │   ├── data-table-features.ts     # Modular TanStack Table v9 features array
    │   ├── data-table.tsx             # Generic DataTable wrapper (default pageSize: 30)
    │   ├── pagination.tsx             # DataTablePagination component
    │   └── types.ts                   # SongTableMeta & @tanstack/react-table TableMeta augmentation
    ├── hooks/
    │   ├── use-ahx-player.ts          # React hook binding AHXSong to AHXMaster
    │   └── use-audio-player.ts        # AudioPlayerController & AudioPlayerStatus interfaces
    ├── lib/
    │   ├── ahx-master.ts              # AudioPlayerController implementation (Web Audio mixer + fade-out)
    │   ├── ahx-output.ts              # Sample mixing buffer & master volume
    │   ├── ahx-player.ts              # AHX sequencer, IRQ & duration calculation (calculateTotalTicks)
    │   └── ahx-song.ts                # Binary parser (LoadSongFromBuffer)
    ├── routes/
    │   └── index.tsx                  # Main catalog route rendering SongTable & PlayerTrack
    └── server/actions/songs/
        ├── getSongs.ts                # Server action returning paginated SongMetadata
        └── getSongById.ts             # Server action returning decompressed AHX binary stream
```

---

## 3. Database & Compression Architecture

- **Source to SQLite (`scripts/build-ahx-db.ts`):**
  - Reads ~1,300+ `.ahx` modules asynchronously from `./src/AHX.tar.gz`, extracts the folder name after `AHX/` as `Artist`, and precalculates exact `DurationSeconds` and `TotalTicks` using a shared `AHXPlayer` instance.
  - Compresses each raw binary with `node:zlib` `brotliCompressSync` (`BROTLI_PARAM_QUALITY: 11`), reducing total size from ~8.6 MB to ~1.9 MB.
  - Configures `PRAGMA page_size = 1024;` **before** table creation, inserts inside a single synchronous `db.transaction()`, and finishes with `VACUUM;` and `PRAGMA journal_mode = DELETE;`.
- **Schema Conventions (`src/db/schema.ts`):**
  - Table name: `Songs`. All SQL column names use **PascalCase**; Drizzle TypeScript properties use **camelCase** (or match `SongMetadata` as projected in `getSongs`).
  - Columns: `Id` (PK), `Slug` (unique), `Artist`, `Filename`, `Title`, `DurationSeconds`, `TotalTicks`, `SubsongCount`, `PositionCount`, `TrackLength`, `SpeedMultiplier`, `InstrumentCount`, `InstrumentsJson` (`mode: "json"`, `string[]`), `FileSize`, `CompressedSize`, `Data` (`blob`, `mode: "buffer"`), `CreatedAt` (ISO 8601 `TEXT`).
- **Server-Only Access:**
  - `src/db/*` must only be imported in server actions/loaders.
  - List queries always exclude `Data` (`SongMetadata = Omit<SongRow, "data">`).
  - `getSongById` decompresses `Data` on the server via `brotliDecompressSync` and returns a binary response. _(Future optimization: serve raw `Data` with `Content-Encoding: br` for zero-CPU browser decompression)._

---

## 4. Audio Engine (`AHXMaster`)

- Implements `AudioPlayerController` (`status`: `"idle" | "loading" | "ready" | "playing" | "paused" | "ended"`).
- **Latency Compensation:** `currentTime` subtracts both `bufferSize / sampleRate` (`8192` samples) and `outputLatency || baseLatency` from `PlayingTime / (50 * speed)`.
- **Sample-Accurate 500ms Fade-Out:**
  - When `!this.loop && this.isSongFinished()` triggers mid-buffer in `mixer()`, `this.Output.Player.Tempo` is set to `0` (freezing new pattern steps while allowing active ADSR envelopes/filters to decay) and `fadeTotalSamples` / `fadeSamplesRemaining` ramp gain linearly from `1.0` to `0.0` over `sampleRate * 0.5` samples.
  - Once `fadeSamplesRemaining === 0`, `waitFinalSilence = true` outputs one final silent buffer before calling `suspend()`, `disconnect()`, and setting `status = "ended"`.
  - `play()`, `seek()`, and `setSong()` must all reset `fadeTotalSamples = 0`, `fadeSamplesRemaining = 0`, `waitFinalSilence = false`, `bufferFull = 0`, and `bufferOffset = 0`.

---

## 5. Playback Context & TanStack Table UI

- **Avoiding Play/Pause Flicker (`src/features/songs/context.tsx`):**
  - `SongProvider` separates `currentSongId` (requested), `loadedSongId` (committed), and `startingSongId` (transitional).
  - `pendingPlaySongIdRef` triggers `player.play()` inside a `useEffect([song, player])` _after_ React commits the new `AHXSong` instance into `useAhxPlayer(song)`.
  - `startingSongId` is cleared only in `Promise.resolve(player.play()).finally(...)` rather than watching `player.status`, preventing a 1-frame flicker when `setSong()` briefly transitions through `"ready"`.
  - `isPlaying` is derived as `player.playing || (loadedSongId !== null && startingSongId === loadedSongId)`.
  - `toggleSong(songId)` calls `player.toggle()` when clicking the already-loaded track, or updates `currentSongId` to fetch and play a new track.
- **TanStack Table v9 Setup (`src/features/songs/`):**
  - `DataTable` initializes `useTable({ features, data, columns, meta, initialState: { pagination: { pageIndex: 0, pageSize: 30 } } })`.
  - `src/features/songs/types.ts` augments `TableMeta<TData extends RowData>` in `@tanstack/react-table` with `Partial<SongTableMeta>` so `table.options.meta` is strictly typed without `Record<string, unknown>` index signature errors.
  - Long `Title` and `Slug` cells use `block max-w-60 truncate` / `block max-w-50 truncate` with native `title` tooltips.
  - `FileSize` and `CompressedSize` use `formatBytes()` (`B`, `KB`, `MB`, `GB`) and display compression savings percentage.

---

## 6. Coding Conventions

- All code, identifiers, and inline comments must be written in **English**.
- Keep `DataTable` generic and decoupled from song state by passing playback handlers and state through `meta` wrapped in `React.useMemo`.
