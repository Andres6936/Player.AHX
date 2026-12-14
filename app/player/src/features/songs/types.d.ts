export interface SongTableMeta {
  activeSongId: number | null;
  isPlaying: boolean;
  onToggleSong: (song: SongMetadata) => void;
}
