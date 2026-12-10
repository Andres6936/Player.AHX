import React from "react";
import { PauseIcon, PlayIcon } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";

import {
  ShadcnTable,
  useShadcnTable,
  type ST_ColumnDef,
} from "@/components/ui/shadcn-table";
import {
  AudioPlayer,
  AudioPlayerPlay,
  AudioPlayerRate,
  AudioPlayerSeek,
  AudioPlayerTime,
} from "@/components/ui/audio-player";

import { AHXSong } from "#/lib/ahx-song";
import { AHXMaster } from "#/lib/ahx-controller";

// Server Actions
import { getSongs } from "#/server/actions/songs/getSongs";
import { getSongByName } from "#/server/actions/songs/getSongByName";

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
  const masterRef = React.useRef<AHXMaster | null>(null);
  const songRef = React.useRef<AHXSong | null>(null);

  React.useEffect(() => {
    (async () => {
      const stream = await getSongByName({
        data: { Name: "AHX" },
      });
      const buffer = await stream.arrayBuffer();

      const song = new AHXSong();
      song.LoadSongFromBuffer(buffer);
      songRef.current = song;

      masterRef.current = new AHXMaster();
      masterRef.current.setSong(songRef.current);
    })();
  }, []);

  return (
    <div className="flex flex-row gap-2 items-center justify-center bg-white py-4 rounded-md shadow">
      {masterRef.current && (
        <AudioPlayer
          className="w-full max-w-md rounded-full border py-1 pr-3 pl-1"
          player={masterRef.current}
        >
          <AudioPlayerPlay className="size-8">
            {({ playing }) => (playing ? <PauseIcon /> : <PlayIcon />)}
          </AudioPlayerPlay>
          <AudioPlayerSeek />
          <AudioPlayerTime type="remaining" />
          <AudioPlayerRate />
        </AudioPlayer>
      )}
    </div>
  );
};

type SongType = {
  path: string;
  name: string;
  folder: string;
  size: number;
};

const SongTable = (props: { items: SongType[] }) => {
  const columns = React.useMemo<ST_ColumnDef<SongType>[]>(
    () => [
      { accessorKey: "index", header: "Índice" },
      { accessorKey: "name", header: "Name" },
      { accessorKey: "path", header: "Path" },
      { accessorKey: "folder", header: "Folder" },
      { accessorKey: "size", header: "Size" },
    ],
    [],
  );
  const table = useShadcnTable({
    columns,
    data: props.items,
    renderTopToolbar: false,
    stTableLayoutProps: {
      className: "min-w-full",
    },
  });
  return <ShadcnTable table={table} />;
};
