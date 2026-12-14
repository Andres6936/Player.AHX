export interface SongTableMeta {
  loadedSongId: number | null;
  isPlaying: boolean;
  onToggleSong: (song: SongMetadata) => void;
}
