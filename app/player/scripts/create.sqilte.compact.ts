// scripts/compact-ahx-db.ts
import { Database } from "bun:sqlite";
import { rm } from "node:fs/promises";
import { brotliCompressSync, constants } from "node:zlib";

const SOURCE_DB = "./AHX.sqlite";
const TARGET_DB = "./AHX.compact.sqlite";

interface SourceSongRow {
  Id: number;
  Slug: string;
  Filename: string;
  Title: string;
  DurationSeconds: number;
  TotalTicks: number;
  SubsongCount: number;
  PositionCount: number;
  TrackLength: number;
  SpeedMultiplier: number;
  InstrumentCount: number;
  InstrumentsJson: string;
  FileSize: number;
  Data: Uint8Array;
  CreatedAt: string;
}

async function main() {
  await rm(TARGET_DB, { force: true });

  const sourceDb = new Database(SOURCE_DB, { readonly: true });
  const targetDb = new Database(TARGET_DB, { create: true });

  // Must be set before creating any tables
  targetDb.run(`
    PRAGMA page_size = 1024;
    PRAGMA journal_mode = OFF;
    PRAGMA synchronous = OFF;

    CREATE TABLE Songs (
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
      CompressedSize INTEGER NOT NULL,
      Data BLOB NOT NULL,
      CreatedAt TEXT NOT NULL
    );
  `);

  const rows = sourceDb
    .query("SELECT * FROM Songs ORDER BY Id ASC")
    .all() as SourceSongRow[];

  const insertSong = targetDb.prepare(`
    INSERT INTO Songs (
      Id,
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
      CompressedSize,
      Data,
      CreatedAt
    ) VALUES (
      $Id,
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
      $CompressedSize,
      $Data,
      $CreatedAt
    )
  `);

  const migrate = targetDb.transaction(() => {
    for (const row of rows) {
      const compressed = brotliCompressSync(row.Data, {
        params: {
          [constants.BROTLI_PARAM_QUALITY]: 11,
          [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_GENERIC,
          [constants.BROTLI_PARAM_SIZE_HINT]: row.Data.byteLength,
        },
      });

      insertSong.run({
        $Id: row.Id,
        $Slug: row.Slug,
        $Filename: row.Filename,
        $Title: row.Title,
        $DurationSeconds: row.DurationSeconds,
        $TotalTicks: row.TotalTicks,
        $SubsongCount: row.SubsongCount,
        $PositionCount: row.PositionCount,
        $TrackLength: row.TrackLength,
        $SpeedMultiplier: row.SpeedMultiplier,
        $InstrumentCount: row.InstrumentCount,
        $InstrumentsJson: row.InstrumentsJson,
        $FileSize: row.FileSize,
        $CompressedSize: compressed.byteLength,
        $Data: new Uint8Array(compressed),
        $CreatedAt: row.CreatedAt,
      });
    }
  });

  migrate();

  // Repack pages and switch to single-file journal mode
  targetDb.run(`
    VACUUM;
    PRAGMA journal_mode = DELETE;
  `);

  sourceDb.close();
  targetDb.close();

  const beforeMB = (Bun.file(SOURCE_DB).size / (1024 * 1024)).toFixed(2);
  const afterMB = (Bun.file(TARGET_DB).size / (1024 * 1024)).toFixed(2);
  console.log(
    `Compacted ${rows.length} songs: ${beforeMB} MB -> ${afterMB} MB`,
  );
}

main();
