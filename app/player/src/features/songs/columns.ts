"use client";

import { createColumnHelper } from "@tanstack/react-table";

import { type DataTableFeatures } from "./data-table-features";
import type { SongMetadata } from "#/db/schema";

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
]);
