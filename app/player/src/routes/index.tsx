import { createFileRoute } from "@tanstack/react-router";
import React from "react";
import {
  ShadcnTable,
  useShadcnTable,
  type ST_ColumnDef,
} from "@/components/ui/shadcn-table";

import { getSongs } from "#/server/actions/songs/getSongs";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [items, setItems] = React.useState([]);

  React.useEffect(() => {
    console.log("Start ...");
    (async () => {
      const songs = await getSongs({
        data: {
          Page: 1,
          PageSize: 20,
        },
      });
      setItems(songs.body.Items);
    })();
  }, []);

  return (
    <div className="flex flex-col p-8 min-h-screen min-w-screen">
      <div className="relative flex flex-1">
        <div className="absolute inset-0 flex flex-1">
          <SongTable items={items} />
        </div>
      </div>
      <div>
        <p>Table</p>
      </div>
    </div>
  );
}

type SongType = {
  path: string;
  name: string;
  folder: string;
  size: number;
};

const SongTable = (props: { items: SongType[] }) => {
  const columns = React.useMemo<ST_ColumnDef<SongType>[]>(
    () => [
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
    stTableLayoutProps: {
      className: "min-w-full",
    },
  });
  return <ShadcnTable table={table} />;
};
