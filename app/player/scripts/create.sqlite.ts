import { Database } from "bun:sqlite";
import { basename } from "node:path";

import { AHXPlayer } from "./src/lib/ahx-player";
import { AHXSong } from "./src/lib/ahx-song";

const ARCHIVE_PATH = "./src/AHX.tar.gz";
const DB_PATH = "./AHX.sqlite";

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

Bun.zstdCompressSync(await Bun.file("").arrayBuffer(), {
  level: 19,
});

async function main() {
  const db = new Database(DB_PATH, { create: true });

  db.run(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS Songs (
      Id INTEGER PRIMARY KEY AUTOINCREMENT,
      Slug TEXT NOT NULL UNIQUE,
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
      Data BLOB NOT NULL,
      CreatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_Songs_Title ON Songs(Title);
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
      Data,
      CreatedAt
    ) VALUES (
      $Slug,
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
      $Data,
      $CreatedAt
    )
    ON CONFLICT(Slug) DO UPDATE SET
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

      const song = new AHXSong();
      song.LoadSongFromBuffer(buffer);

      player.InitSong(song);
      player.InitSubsong(0);
      player.calculateTotalTicks();

      const speed = song.SpeedMultiplier || 1;
      const durationSeconds = player.totalTicks / (50 * speed);

      const rawTitle = song.Name?.trim() || filename.replace(/\.ahx$/i, "");
      const baseSlug =
        toSlug(rawTitle) || toSlug(filename.replace(/\.ahx$/i, ""));

      // Ensure unique slugs if two files share the same internal title
      let slug = baseSlug;
      let suffix = 2;
      while (usedSlugs.has(slug)) {
        slug = `${baseSlug}-${suffix++}`;
      }
      usedSlugs.add(slug);

      const instrumentNames = song.Instruments.slice(1) // Index 0 in AHX is unused
        .map((inst) => inst?.Name?.trim() ?? "")
        .filter(Boolean);

      insertSong.run({
        $Slug: slug,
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
        $FileSize: buffer.byteLength,
        $Data: new Uint8Array(buffer),
        $CreatedAt: now,
      });

      importedCount++;
    }
  });

  importBatch();
  db.close();

  console.log(`Imported ${importedCount} AHX tracks into ${DB_PATH}`);
}

main();
