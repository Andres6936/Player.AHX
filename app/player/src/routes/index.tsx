import React from "react";
import { PauseIcon, PlayIcon, MusicIcon } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";

import {
  AudioPlayer,
  AudioPlayerPlay,
  AudioPlayerRate,
  AudioPlayerSeek,
  AudioPlayerTime,
  AudioPlayerTitle,
  AudioPlayerDescription,
  AudioPlayerVolume,
} from "@/components/ui/audio-player";

import { DataTable } from "#/features/songs/data-table";
import { columns } from "#/features/songs/columns";
import { SongProvider, useSongContext } from "#/features/songs/context";
import type { SongMetadata } from "#/db/schema";
import type { SongTableMeta } from "#/features/songs/types";

// Server Actions
import { getSongs } from "#/server/actions/songs/getSongs";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [items, setItems] = React.useState<SongMetadata[]>([]);

  React.useEffect(() => {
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
  const { player, metadata } = useSongContext();

  return (
    <div className="flex flex-row gap-2 px-3 items-center bg-white py-2 shadow">
      <div className="flex flex-row flex-1 gap-2 self-start border p-1 pr-4 rounded-lg max-w-2/5">
        <span className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-lg shrink-0">
          <MusicIcon className="size-5" />
        </span>
        <div className="flex flex-col min-w-0 flex-1">
          <AudioPlayerTitle title={metadata?.Title} className="truncate">
            {metadata?.Title}
          </AudioPlayerTitle>
          <AudioPlayerDescription>{metadata?.Artist}</AudioPlayerDescription>
        </div>
      </div>

      <div className="flex flex-row flex-1 gap-2 items-center justify-end">
        <AudioPlayer
          className="w-full max-w-lg rounded-full border py-1 pr-3 pl-1"
          player={player}
        >
          <AudioPlayerPlay className="size-8">
            {({ playing }) => (playing ? <PauseIcon /> : <PlayIcon />)}
          </AudioPlayerPlay>
          <AudioPlayerTime />
          <AudioPlayerSeek />
          <AudioPlayerTime type="remaining" />
          <AudioPlayerRate />
          <AudioPlayerVolume />
        </AudioPlayer>
      </div>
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
        onToggleSong: (song) => toggleSong(song),
      }) satisfies SongTableMeta,
    [loadedSongId, isPlaying, toggleSong],
  );

  return (
    <DataTable
      columns={columns}
      data={props.items}
      meta={meta}
      onRowClick={(song) => toggleSong(song)}
    />
  );
};
