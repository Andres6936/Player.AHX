import React from "react";

import { useAhxPlayer } from "#/hooks/use-ahx-player";
import { AHXSong } from "#/lib/ahx-song";
import type { AudioPlayerController } from "#/hooks/use-audio-player";

// Server Action
import { getSongById } from "#/server/actions/songs/getSongById";

type SongContextType = {
  player: AudioPlayerController;
  song: AHXSong | null;
  setSong: (song: SongContextType["song"]) => void;
  currentSongId: number | null;
  setCurrentSongId: (songId: SongContextType["currentSongId"]) => void;
};

const SongContext = React.createContext<SongContextType | null>(null);

const SongProvider = (props: React.PropsWithChildren<{}>) => {
  const [song, setSong] = React.useState<SongContextType["song"]>(null);
  const [currentSongId, setCurrentSongId] =
    React.useState<SongContextType["currentSongId"]>(null);

  const player = useAhxPlayer(song);

  React.useEffect(() => {
    (async () => {
      if (!currentSongId) return;
      const stream = await getSongById({
        data: { Id: currentSongId },
      });
      if (!stream.ok) return;
      const buffer = await stream.arrayBuffer();

      const song = new AHXSong();
      song.LoadSongFromBuffer(buffer);
      setSong(song);
    })();
  }, [currentSongId]);

  return (
    <SongContext.Provider
      value={{
        player,
        song,
        setSong,
        currentSongId,
        setCurrentSongId,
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
