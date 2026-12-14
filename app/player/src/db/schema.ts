import {
  blob,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const Songs = sqliteTable("Songs", {
  Id: integer("Id").primaryKey({ autoIncrement: true }),
  Slug: text("Slug").notNull().unique(),
  Artist: text("Artist").notNull(),
  Filename: text("Filename").notNull(),
  Title: text("Title").notNull(),
  DurationSeconds: real("DurationSeconds").notNull().default(0),
  TotalTicks: integer("TotalTicks").notNull().default(0),
  SubsongCount: integer("SubsongCount").notNull().default(1),
  PositionCount: integer("PositionCount").notNull().default(0),
  TrackLength: integer("TrackLength").notNull().default(64),
  SpeedMultiplier: integer("SpeedMultiplier").notNull().default(1),
  InstrumentCount: integer("InstrumentCount").notNull().default(0),
  Instruments: text("InstrumentsJson", { mode: "json" })
    .$type<string[]>()
    .notNull()
    .default([]),
  FileSize: integer("FileSize").notNull(),
  CompressedSize: integer("CompressedSize").notNull(),
  Data: blob("Data", { mode: "buffer" }).notNull(),
  CreatedAt: text("CreatedAt").notNull(),
});

export type SongRow = typeof Songs.$inferSelect;
export type SongMetadata = Omit<SongRow, "Data">;
