import { createServerFn } from "@tanstack/react-start";
import { getSongBinaryById as getBinaryById } from "#/db/songs/queries";

type GetSongByIdInput = {
  Id: number;
};

export const getSongBinaryById = createServerFn({ method: "GET" })
  .validator((input: GetSongByIdInput) => ({
    Id: input.Id,
  }))
  .handler(async ({ data }) => {
    const { Id } = data;
    const buffer = await getBinaryById(Id);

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
        "Content-Encoding": "br",
        "Cache-Control": "public, max-age=3600",
      },
    });
  });
