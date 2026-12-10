import { createServerFn } from "@tanstack/react-start";

type GetSongByNameInput = {
  Name?: string;
};

export const getSongByName = createServerFn({ method: "GET" })
  .validator((input: GetSongByNameInput) => ({
    Name: input.Name ?? "",
  }))
  .handler(async ({ data }) => {
    const { Name } = data;

    const bytes = await Bun.file("./src/AHX.tar.gz").bytes();
    const archive = new Bun.Archive(bytes);
    const files = await archive.files();

    const [_, file] = Array.from(files).at(374)!;
    const buffer = await file.arrayBuffer();

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "public, max-age=3600",
      },
    });
  });
