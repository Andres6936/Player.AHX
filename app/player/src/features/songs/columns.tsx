"use client";

import { PauseIcon, PlayIcon } from "lucide-react";
import { createColumnHelper } from "@tanstack/react-table";

import { Button } from "@/components/ui/button";

import { type DataTableFeatures } from "./data-table-features";
import type { SongMetadata } from "#/db/schema";
import type { SongTableMeta } from "./types";

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";

  const k = 1024;
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(k)),
    units.length - 1,
  );

  const value = bytes / Math.pow(k, index);
  const formatted =
    index === 0 ? Math.round(value).toString() : value.toFixed(decimals);

  return `${formatted} ${units[index]}`;
}

// Use `accessor` for data columns and `display` for columns without one.
const columnHelper = createColumnHelper<DataTableFeatures, SongMetadata>();

export const columns = columnHelper.columns([
  columnHelper.display({
    id: "Actions",
    header: "",
    cell: ({ row, table }) => {
      const meta = table.options.meta as SongTableMeta | undefined;
      const song = row.original;

      const isCurrent = meta?.loadedSongId === song.Id;
      const isPlayingThis = isCurrent && Boolean(meta?.isPlaying);

      return (
        <Button
          type="button"
          variant={isCurrent ? "secondary" : "ghost"}
          size="icon"
          className="h-5 w-5"
          aria-label={
            isPlayingThis ? `Pause ${song.Title}` : `Play ${song.Title}`
          }
          onClick={(e) => {
            e.stopPropagation();
            meta?.onToggleSong(song);
          }}
        >
          {isPlayingThis ? (
            <PauseIcon className="h-3 w-3 text-primary" />
          ) : (
            <PlayIcon
              className={
                isCurrent
                  ? "h-3 w-3 text-primary"
                  : "h-3 w-3 text-muted-foreground"
              }
            />
          )}
        </Button>
      );
    },
  }),
  columnHelper.accessor("Id", {
    header: "Id",
  }),
  columnHelper.accessor("Artist", {
    header: "Artist",
  }),
  columnHelper.accessor("Title", {
    header: "Title",
    cell: ({ getValue }) => {
      const value = getValue();
      return (
        <span className="block max-w-60 truncate" title={value}>
          {value}
        </span>
      );
    },
  }),
  columnHelper.accessor("Slug", {
    header: "Slug",
    cell: ({ getValue }) => {
      const value = getValue();
      return (
        <span
          className="block max-w-50 truncate font-mono text-xs text-muted-foreground"
          title={value}
        >
          {value}
        </span>
      );
    },
  }),
  columnHelper.accessor("FileSize", {
    header: "Orginal Size",
    cell: ({ row }) => (
      <span className="font-mono text-sm">
        {formatBytes(row.original.FileSize)}
      </span>
    ),
  }),
  columnHelper.accessor("CompressedSize", {
    header: "Compressed",
    cell: ({ row }) => {
      const { FileSize, CompressedSize } = row.original;
      const ratio =
        FileSize > 0 ? Math.round((1 - CompressedSize / FileSize) * 100) : 0;

      return (
        <div className="flex items-center gap-1.5 font-mono text-sm">
          <span>{formatBytes(CompressedSize)}</span>
          {ratio > 0 && (
            <span className="text-xs text-muted-foreground">(-{ratio}%)</span>
          )}
        </div>
      );
    },
  }),
  columnHelper.accessor("DurationSeconds", {
    header: "Duration",
    cell: ({ row }) => (
      <span className="font-mono text-sm">
        {formatDuration(row.original.DurationSeconds)}
      </span>
    ),
  }),
]);
