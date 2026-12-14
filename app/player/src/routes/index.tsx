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

// Server Actions
import { getSongs } from "#/server/actions/songs/getSongs";
import { getSongByName } from "#/server/actions/songs/getSongByName";
import { useAhxPlayer } from "#/hooks/use-ahx-player";
import { DataTable } from "#/features/songs/data-table";
import { columns } from "#/features/songs/columns";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [items, setItems] = React.useState([]);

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
    <div className="flex flex-col gap-2 py-4 px-5 min-h-screen min-w-screen">
      <div className="relative flex flex-1">
        <div className="absolute inset-0 flex flex-1">
          <SongTable items={items} />
        </div>
      </div>
      <div>
        <PlayerTrack />
      </div>
    </div>
  );
}

const PlayerTrack = () => {
  const [song, setSong] = React.useState<AHXSong | null>(null);

  const player = useAhxPlayer(song);

  React.useEffect(() => {
    (async () => {
      const stream = await getSongByName({
        data: { Name: "AHX" },
      });
      const buffer = await stream.arrayBuffer();

      const song = new AHXSong();
      song.LoadSongFromBuffer(buffer);
      setSong(song);
    })();
  }, []);

  return (
    <div className="flex flex-row gap-2 items-center justify-center bg-white py-4 rounded-md shadow">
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

type SongType = {
  Id: string;
  Filename: string;
  Title: string;
  Slug: string;
  FileSize: number;
};

const SongTable = (props: { items: SongType[] }) => {
  return <DataTable columns={columns} data={props.items} />;
};
