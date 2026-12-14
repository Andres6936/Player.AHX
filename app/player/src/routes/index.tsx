import React from "react";
import { PauseIcon, PlayIcon } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";

import {
  AudioPlayer,
  AudioPlayerPlay,
  AudioPlayerRate,
  AudioPlayerSeek,
  AudioPlayerTime,
} from "@/components/ui/audio-player";

import { AHXSong } from "#/lib/ahx-song";
import { useAhxPlayer } from "#/hooks/use-ahx-player";
import { DataTable } from "#/features/songs/data-table";
import { columns } from "#/features/songs/columns";
import { SongProvider, useSongContext } from "#/features/songs/context";
import type { SongMetadata } from "#/db/schema";
import type { SongTableMeta } from "#/features/songs/types";

// Server Actions
import { getSongs } from "#/server/actions/songs/getSongs";
import { getSongById } from "#/server/actions/songs/getSongById";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [items, setItems] = React.useState<SongMetadata[]>([]);

  React.useEffect(() => {
    console.log("Start ...");
    (async () => {
      const songs = await getSongs({
        data: {
          Page: 4,
          PageSize: 100,
        },
      });
      setItems(songs.body.Items);
    })();
  }, []);

  return (
    <SongProvider>
      <div className="flex flex-col min-h-screen min-w-screen">
        <div className="relative flex flex-1">
          <div className="absolute inset-0 flex flex-1">
            <SongTable items={items} />
          </div>
        </div>
        <div>
          <PlayerTrack />
        </div>
      </div>
    </SongProvider>
  );
}

const PlayerTrack = () => {
  const { player } = useSongContext();

  return (
    <div className="flex flex-row gap-2 items-center justify-center bg-white py-4 shadow">
      <AudioPlayer
        className="w-full max-w-md rounded-full border py-1 pr-3 pl-1"
        player={player}
      >
        <AudioPlayerPlay className="size-8">
          {({ playing }) => (playing ? <PauseIcon /> : <PlayIcon />)}
        </AudioPlayerPlay>
        <AudioPlayerSeek />
        <AudioPlayerTime type="remaining" />
        <AudioPlayerRate />
      </AudioPlayer>
    </div>
  );
};

const SongTable = (props: { items: SongMetadata[] }) => {
  const { loadedSongId, isPlaying, toggleSong } = useSongContext();

  const meta = React.useMemo<SongTableMeta>(
    () =>
      ({
        loadedSongId,
        isPlaying,
        onToggleSong: (song) => toggleSong(song.Id),
      }) satisfies SongTableMeta,
    [loadedSongId, isPlaying, toggleSong],
  );

  return (
    <DataTable
      columns={columns}
      data={props.items}
      meta={meta}
      onRowClick={(song) => toggleSong(song.Id)}
    />
  );
};
