import React from "react";

type SongContextType = {
  currentSongId: number | null;
  setCurrentSongId: (songId: SongContextType["currentSongId"]) => void;
};

const SongContext = React.createContext<SongContextType | null>(null);

const SongProvider = (props: React.PropsWithChildren<{}>) => {
  const [currentSongId, setCurrentSongId] =
    React.useState<SongContextType["currentSongId"]>(null);

  return (
    <SongContext.Provider
      value={{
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
