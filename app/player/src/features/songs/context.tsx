import React from "react";

import { useAhxPlayer } from "#/hooks/use-ahx-player";
import { AHXSong } from "#/lib/ahx-song";
import type { SongMetadata } from "#/db/schema";
import type { AudioPlayerController } from "#/hooks/use-audio-player";

// Server Action
import { getSongBinaryById } from "#/server/actions/songs/getSongBinaryById";

type SongContextType = {
  player: AudioPlayerController;
  metadata: SongMetadata | null;
  currentSongId: number | null;
  // Database ID of the song actually parsed and committed to the player.
  loadedSongId: number | null;
  // Unified playback state bridging transitional states to prevent UI icon flicker.
  isPlaying: boolean;
  // Toggles play/pause if the track is already loaded, or fetches and plays a new one.
  toggleSong: (song: SongMetadata) => void;
};

const SongContext = React.createContext<SongContextType | null>(null);

/**
 * Manages AHX binary fetching, module parsing, and playback state synchronization
 * across the catalog table and persistent audio player controls.
 */
const SongProvider = (props: React.PropsWithChildren<{}>) => {
  const [song, setSong] = React.useState<AHXSong | null>(null);
  const [metadata, setMetadata] = React.useState<SongMetadata | null>(null);
  const [currentSongId, setCurrentSongId] =
    React.useState<SongContextType["currentSongId"]>(null);
  const [loadedSongId, setLoadedSongId] = React.useState<number | null>(null);

  // Tracks the song ID currently initializing AudioContext playback to bridge
  // the brief "ready" status window between `setSong()` and `player.play()`.
  const [startingSongId, setStartingSongId] = React.useState<number | null>(
    null,
  );

  // Stores the target song ID that must auto-play once React commits `song`.
  const pendingPlaySongIdRef = React.useRef<number | null>(null);

  const player = useAhxPlayer(song);

  // Start playback only after React commits the new `AHXSong` instance into
  // `useAhxPlayer`, avoiding race conditions with `controller.setSong()`.
  React.useEffect(
    function TriggerPlayOnlyAfterCommit() {
      const targetId = pendingPlaySongIdRef.current;
      if (!song || targetId === null) return;
      pendingPlaySongIdRef.current = null;

      // Clear the transitional starting flag only after `play()` settles,
      // ignoring stale `player.status` values from the previous track.
      Promise.resolve(player.play()).finally(() => {
        setStartingSongId((prev) => (prev === targetId ? null : prev));
      });
    },
    [song, player],
  );

  /**
   * Parses raw AHX binary data into an `AHXSong` instance and schedules
   * immediate playback on the next render commit.
   */
  const setSongAndPlay = React.useEffectEvent(
    (songId: number, buffer: ArrayBuffer) => {
      const nextSong = new AHXSong();
      nextSong.LoadSongFromBuffer(buffer);

      pendingPlaySongIdRef.current = songId;
      setLoadedSongId(songId);
      setStartingSongId(songId);
      setSong(nextSong);
    },
  );

  React.useEffect(
    function TriggerGetBinaryAndPlay() {
      if (!currentSongId) return;
      let cancelled = false;

      (async () => {
        const stream = await getSongBinaryById({
          data: { Id: currentSongId },
        });
        if (!stream.ok || cancelled) return;
        const buffer = await stream.arrayBuffer();
        if (cancelled) return;
        setSongAndPlay(currentSongId, buffer);
      })();

      // Abort stale requests if the user switches tracks before the fetch completes
      return () => {
        cancelled = true;
      };
    },
    [currentSongId],
  );

  const toggleSong = React.useCallback(
    (songMetadata: SongMetadata) => {
      // Same track already loaded: toggle playback without re-fetching the binary
      if (songMetadata.Id === currentSongId && song) {
        player.toggle();
        return;
      }
      setMetadata(songMetadata);
      setCurrentSongId(songMetadata.Id);
    },
    [currentSongId, song, player],
  );

  // Treat the loaded track as playing while `AudioContext` is resuming/starting
  const isPlaying =
    player.playing ||
    (loadedSongId !== null && startingSongId === loadedSongId);

  return (
    <SongContext.Provider
      value={{
        player,
        metadata,
        currentSongId,
        loadedSongId,
        isPlaying,
        toggleSong,
      }}
    >
      {props.children}
    </SongContext.Provider>
  );
};

const useSongContext = () => {
  const context = React.useContext(SongContext);
  if (!context) {
    throw new Error("Cannot use the SongContext outside of Provider");
  }
  return context;
};

export { SongProvider, useSongContext };
