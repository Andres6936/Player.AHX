import { getAllSongs } from "#/db/songs/queries";
import { createServerFn } from "@tanstack/react-start";

type GetSongsInput = {
  Page?: number;
  PageSize?: number;
  SortBy?: "name" | "folder" | "size";
  SortOrder?: "asc" | "desc";
};

export const getSongs = createServerFn({ method: "GET" })
  .validator((input: GetSongsInput) => ({
    Page: Math.max(1, input.Page ?? 1),
    PageSize: Math.min(200, Math.max(1, input.PageSize ?? 20)),
    SortBy: input.SortBy ?? "folder",
    SortOrder: input.SortOrder ?? "asc",
  }))
  .handler(async ({ data }) => {
    const { Page, PageSize, SortBy, SortOrder } = data;

    const songs = await getAllSongs();
    const total = songs.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / PageSize);

    return {
      statusCode: 200,
      body: {
        Items: songs,
        Pagination: {
          Page,
          PageSize,
          Total: total,
          TotalPages: totalPages,
          HasNext: Page < totalPages,
          HasPrev: Page > 1,
        },
      },
    };
  });
