import { asc, eq, like } from "drizzle-orm";
import { brotliDecompressSync } from "node:zlib";

import { db } from "#/db/index";
import { type SongMetadata, Songs } from "#/db/schema";

const MetadataColumns = {
  Id: Songs.Id,
  Slug: Songs.Slug,
  Artist: Songs.Artist,
  Filename: Songs.Filename,
  Title: Songs.Title,
  DurationSeconds: Songs.DurationSeconds,
  TotalTicks: Songs.TotalTicks,
  SubsongCount: Songs.SubsongCount,
  PositionCount: Songs.PositionCount,
  TrackLength: Songs.TrackLength,
  SpeedMultiplier: Songs.SpeedMultiplier,
  InstrumentCount: Songs.InstrumentCount,
  Instruments: Songs.Instruments,
  FileSize: Songs.FileSize,
  CompressedSize: Songs.CompressedSize,
  CreatedAt: Songs.CreatedAt,
};

export async function getAllSongs(): Promise<SongMetadata[]> {
  return db.select(MetadataColumns).from(Songs).orderBy(asc(Songs.Id));
}

export async function searchSongsByTitle(
  query: string,
): Promise<SongMetadata[]> {
  return db
    .select(MetadataColumns)
    .from(Songs)
    .where(like(Songs.Title, `%${query}%`))
    .orderBy(asc(Songs.Id));
}

export async function getSongById(id: number) {
  const [row] = await db
    .select(MetadataColumns)
    .from(Songs)
    .where(eq(Songs.Id, id))
    .limit(1);

  if (!row) return null;
  return row;
}

export async function getSongBinaryById(
  id: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const [row] = await db
    .select({ Data: Songs.Data })
    .from(Songs)
    .where(eq(Songs.Id, id))
    .limit(1);

  if (!row) return null;
  return new Uint8Array(row.Data);
  // const copy = new Uint8Array(row.Data.byteLength);
  // copy.set(row.Data);
  // return copy;
}
