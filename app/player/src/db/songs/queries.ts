import { asc, eq, like } from "drizzle-orm";
import { brotliDecompressSync } from "node:zlib";

import { db } from "#/db/index";
import { type SongMetadata, Songs } from "#/db/schema";

const MetadataColumns = {
  Id: Songs.Id,
  Slug: Songs.Slug,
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
  return db.select(MetadataColumns).from(Songs).orderBy(asc(Songs.Title));
}

export async function searchSongsByTitle(
  query: string,
): Promise<SongMetadata[]> {
  return db
    .select(MetadataColumns)
    .from(Songs)
    .where(like(Songs.Title, `%${query}%`))
    .orderBy(asc(Songs.Title));
}

export async function getSongBinaryBySlug(
  slug: string,
): Promise<Uint8Array | null> {
  const [row] = await db
    .select({ Data: Songs.Data })
    .from(Songs)
    .where(eq(Songs.Slug, slug))
    .limit(1);

  if (!row) return null;

  return new Uint8Array(brotliDecompressSync(row.Data));
}
