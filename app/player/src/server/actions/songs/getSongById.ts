import { createServerFn } from "@tanstack/react-start";
import { getSongBinaryById } from "#/db/songs/queries";

type GetSongByIdInput = {
  Id: number;
};

export const getSongById = createServerFn({ method: "GET" })
  .validator((input: GetSongByIdInput) => ({
    Id: input.Id,
  }))
  .handler(async ({ data }) => {
    const { Id } = data;
    const buffer = await getSongBinaryById(Id);

    if (!buffer) {
      return new Response("Not exist song by id: " + Id, {
        status: 404,
      });
    }

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "public, max-age=3600",
      },
    });
  });
