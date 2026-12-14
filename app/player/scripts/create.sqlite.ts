import { Database } from "bun:sqlite";
import { rm } from "node:fs/promises";
import { basename } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

import { AHXPlayer } from "#/lib/ahx-player";
import { AHXSong } from "#/lib/ahx-song";

const ARCHIVE_PATH = "./src/AHX.tar.gz";
const DB_PATH = "./AHX.compact.sqlite";

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractArtistFolder(entryPath: string): string {
  const normalized = entryPath.replace(/\\/g, "/").replace(/^\.?\//, "");
  const segments = normalized.split("/").filter(Boolean);

  if (segments[0]?.toLowerCase() === "ahx") {
    segments.shift();
  }

  // Remove the filename at the end and join any remaining folder segments
  const folderParts = segments.slice(0, -1);
  return folderParts.length > 0 ? folderParts.join("/") : "Unknown";
}

async function main() {
  await rm(DB_PATH, { force: true });
  await rm(`${DB_PATH}-wal`, { force: true });
  await rm(`${DB_PATH}-shm`, { force: true });

  const db = new Database(DB_PATH, { create: true });

  // Must be set before creating any tables
  db.run(`
    PRAGMA page_size = 1024;
    PRAGMA journal_mode = OFF;
    PRAGMA synchronous = OFF;

    CREATE TABLE Songs (
      Id INTEGER PRIMARY KEY AUTOINCREMENT,
      Slug TEXT NOT NULL UNIQUE,
      Artist TEXT NOT NULL,
      Filename TEXT NOT NULL,
      Title TEXT NOT NULL,
      DurationSeconds REAL NOT NULL DEFAULT 0,
      TotalTicks INTEGER NOT NULL DEFAULT 0,
      SubsongCount INTEGER NOT NULL DEFAULT 1,
      PositionCount INTEGER NOT NULL DEFAULT 0,
      TrackLength INTEGER NOT NULL DEFAULT 64,
      SpeedMultiplier INTEGER NOT NULL DEFAULT 1,
      InstrumentCount INTEGER NOT NULL DEFAULT 0,
      InstrumentsJson TEXT NOT NULL DEFAULT '[]',
      FileSize INTEGER NOT NULL,
      CompressedSize INTEGER NOT NULL,
      Data BLOB NOT NULL,
      CreatedAt TEXT NOT NULL
    );

    CREATE INDEX idx_Songs_Artist ON Songs(Artist);
    CREATE INDEX idx_Songs_Title ON Songs(Title);
  `);

  const archiveBytes = await Bun.file(ARCHIVE_PATH).arrayBuffer();
  const entries = await new Bun.Archive(archiveBytes).files();

  // Read all binary buffers asynchronously before starting the synchronous SQLite transaction
  const files: Array<{ entryPath: string; buffer: ArrayBuffer }> = [];
  for (const [entryPath, file] of entries) {
    if (!entryPath.toLowerCase().endsWith(".ahx")) {
      continue;
    }
    files.push({
      entryPath,
      buffer: await file.arrayBuffer(),
    });
  }

  const insertSong = db.prepare(`
    INSERT INTO Songs (
      Slug,
      Artist,
      Filename,
      Title,
      DurationSeconds,
      TotalTicks,
      SubsongCount,
      PositionCount,
      TrackLength,
      SpeedMultiplier,
      InstrumentCount,
      InstrumentsJson,
      FileSize,
      CompressedSize,
      Data,
      CreatedAt
    ) VALUES (
      $Slug,
      $Artist,
      $Filename,
      $Title,
      $DurationSeconds,
      $TotalTicks,
      $SubsongCount,
      $PositionCount,
      $TrackLength,
      $SpeedMultiplier,
      $InstrumentCount,
      $InstrumentsJson,
      $FileSize,
      $CompressedSize,
      $Data,
      $CreatedAt
    )
    ON CONFLICT(Slug) DO UPDATE SET
      Artist = excluded.Artist,
      Title = excluded.Title,
      DurationSeconds = excluded.DurationSeconds,
      TotalTicks = excluded.TotalTicks,
      SubsongCount = excluded.SubsongCount,
      PositionCount = excluded.PositionCount,
      TrackLength = excluded.TrackLength,
      SpeedMultiplier = excluded.SpeedMultiplier,
      InstrumentCount = excluded.InstrumentCount,
      InstrumentsJson = excluded.InstrumentsJson,
      FileSize = excluded.FileSize,
      CompressedSize = excluded.CompressedSize,
      Data = excluded.Data
  `);

  // Share a single AHXPlayer instance across all files to reuse precomputed wave tables
  const player = new AHXPlayer();
  const usedSlugs = new Set<string>();
  let importedCount = 0;

  const importBatch = db.transaction(() => {
    const now = new Date().toISOString();

    for (const { entryPath, buffer } of files) {
      const filename = basename(entryPath);
      const artist = extractArtistFolder(entryPath);

      const song = new AHXSong();
      song.LoadSongFromBuffer(buffer);

      player.InitSong(song);
      player.InitSubsong(0);
      player.calculateTotalTicks();

      const speed = song.SpeedMultiplier || 1;
      const durationSeconds = player.totalTicks / (50 * speed);

      const rawTitle = song.Name?.trim() || filename.replace(/\.ahx$/i, "");
      const baseSlug =
        toSlug(`${artist}-${rawTitle}`) ||
        toSlug(filename.replace(/\.ahx$/i, ""));

      // Ensure unique slugs if two files share the same artist and title
      let slug = baseSlug;
      let suffix = 2;
      while (usedSlugs.has(slug)) {
        slug = `${baseSlug}-${suffix++}`;
      }
      usedSlugs.add(slug);

      const instrumentNames = song.Instruments.slice(1) // Index 0 in AHX is unused
        .map((inst) => inst?.Name?.trim() ?? "")
        .filter(Boolean);

      const rawBytes = new Uint8Array(buffer);
      const compressed = brotliCompressSync(rawBytes, {
        params: {
          [constants.BROTLI_PARAM_QUALITY]: 11,
          [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_GENERIC,
          [constants.BROTLI_PARAM_SIZE_HINT]: rawBytes.byteLength,
        },
      });

      insertSong.run({
        $Slug: slug,
        $Artist: artist,
        $Filename: filename,
        $Title: rawTitle,
        $DurationSeconds: durationSeconds,
        $TotalTicks: player.totalTicks,
        $SubsongCount: Math.max(1, song.SubsongNr + 1),
        $PositionCount: song.PositionNr,
        $TrackLength: song.TrackLength,
        $SpeedMultiplier: speed,
        $InstrumentCount: instrumentNames.length,
        $InstrumentsJson: JSON.stringify(instrumentNames),
        $FileSize: rawBytes.byteLength,
        $CompressedSize: compressed.byteLength,
        $Data: new Uint8Array(compressed),
        $CreatedAt: now,
      });

      importedCount++;
    }
  });

  importBatch();

  db.run(`
    VACUUM;
    PRAGMA journal_mode = DELETE;
  `);

  db.close();

  const finalMB = (Bun.file(DB_PATH).size / (1024 * 1024)).toFixed(2);
  console.log(
    `Imported and compressed ${importedCount} AHX tracks into ${DB_PATH} (${finalMB} MB)`,
  );
}

main();
