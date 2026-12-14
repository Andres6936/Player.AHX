"use client";

import { createColumnHelper } from "@tanstack/react-table";

import { type DataTableFeatures } from "./data-table-features";
import type { SongMetadata } from "#/db/schema";

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// Use `accessor` for data columns and `display` for columns without one.
const columnHelper = createColumnHelper<DataTableFeatures, SongMetadata>();

export const columns = columnHelper.columns([
  columnHelper.accessor("Id", {
    header: "Id",
  }),
  columnHelper.accessor("Filename", {
    header: "Filename",
  }),
  columnHelper.accessor("Title", {
    header: "Title",
  }),
  columnHelper.accessor("Slug", {
    header: "Slug",
  }),
  columnHelper.accessor("FileSize", {
    header: "FileSize",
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
