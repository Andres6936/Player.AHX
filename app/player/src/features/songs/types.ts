import type { SongMetadata } from "#/db/schema";

export type SongTableMeta = {
  loadedSongId: number | null;
  isPlaying: boolean;
  onToggleSong: (song: SongMetadata) => void;
};
