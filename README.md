![Screenshot](./docs/Screenshot.png)

# AHX Web Music Player

A modern web catalog and chiptune player for **AHX (Abyss' Highest eXperience)** modules—the synthetic Amiga tracker format (1995–1997) inspired by the Commodore 64 SID chip. Built with **Bun**, **React**, **TanStack Table**, **Drizzle ORM**, and the **Web Audio API**.

## Highlights

- **Compact Module Archive:** Over 1,300 AHX tracks pre-indexed with exact durations and stored in a ~1.9 MB SQLite database using Brotli compression.
- **Fast Catalog Browsing:** Sticky-header data table with pagination, track metadata, and original vs. compressed size metrics.
- **Web Audio Synthesizer:** Custom TypeScript port of the AHX replayer featuring latency-compensated seeking, playback rate control, and smooth 500ms fade-outs.

## Tech Stack

| Layer                  | Technology                                            |
| :--------------------- | :---------------------------------------------------- |
| **Runtime & Database** | Bun (`bun:sqlite`), Drizzle ORM, Brotli (`node:zlib`) |
| **Frontend & Routing** | React 19, TypeScript, TanStack Router / Start         |
| **Data Grid & UI**     | TanStack Table v9, Tailwind CSS, shadcn/ui            |
| **Audio Engine**       | Web Audio API (Custom TypeScript AHX Replayer)        |

## Quick Start

```bash
# Install dependencies
bun install

# Start the development server
bun run dev
```

### Rebuilding the SQLite Catalog (Optional)

If you update `./src/AHX.tar.gz`, regenerate `./AHX.sqlite` with:

```bash
bun run scripts/create.sqlite.ts
```

## Credits & Acknowledgments

- Inspired by and adapted from [bryc/ahx-web-player](https://github.com/bryc/ahx-web-player) — special thanks to **bryc** for the original web player, compatibility patches, and curated AHX collection.
- Original JavaScript AHX replayer by **bartman/abyss**.
- AHX format originally created by **dexter/abyss** and **pink/abyss**.
