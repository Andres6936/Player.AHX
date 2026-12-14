import React from "react";

import { useAhxPlayer } from "#/hooks/use-ahx-player";
import { AHXSong } from "#/lib/ahx-song";
import type { AudioPlayerController } from "#/hooks/use-audio-player";

// Server Action
import { getSongById } from "#/server/actions/songs/getSongById";

type SongContextType = {
  player: AudioPlayerController;
  currentSongId: number | null;
  loadedSongId: number | null;
  isPlaying: boolean;
  toggleSong: (songId: number) => void;
};

const SongContext = React.createContext<SongContextType | null>(null);

const SongProvider = (props: React.PropsWithChildren<{}>) => {
  const [song, setSong] = React.useState<SongContextType["song"]>(null);
  const [currentSongId, setCurrentSongId] =
    React.useState<SongContextType["currentSongId"]>(null);
  const [loadedSongId, setLoadedSongId] = React.useState<number | null>(null);
  const [startingSongId, setStartingSongId] = React.useState<number | null>(
    null,
  );
  const pendingPlaySongIdRef = React.useRef<number | null>(null);

  const player = useAhxPlayer(song);

  // Trigger play only after React commits the new `song` into `useAhxPlayer`
  React.useEffect(
    function TriggerPlayOnlyAfterCommit() {
      const targetId = pendingPlaySongIdRef.current;
      if (!song || targetId === null) return;
      pendingPlaySongIdRef.current = null;

      Promise.resolve(player.play()).finally(() => {
        setStartingSongId((prev) => (prev === targetId ? null : prev));
      });
    },
    [song, player],
  );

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
        const stream = await getSongById({
          data: { Id: currentSongId },
        });
        if (!stream.ok || cancelled) return;
        const buffer = await stream.arrayBuffer();
        if (cancelled) return;
        setSongAndPlay(currentSongId, buffer);
      })();

      return () => {
        cancelled = true;
      };
    },
    [currentSongId],
  );

  const toggleSong = React.useCallback(
    (songId: number) => {
      if (songId === currentSongId && song) {
        player.toggle();
        return;
      }
      setCurrentSongId(songId);
    },
    [currentSongId, song, player],
  );

  const isPlaying =
    player.playing ||
    (loadedSongId !== null && startingSongId === loadedSongId);

  return (
    <SongContext.Provider
      value={{
        player,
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
