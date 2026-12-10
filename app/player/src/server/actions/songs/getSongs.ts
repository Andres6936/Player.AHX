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

    const bytes = await Bun.file("./src/AHX.tar.gz").bytes();
    const archive = new Bun.Archive(bytes);
    const files = await archive.files();

    // 1. Transformar cada entrada en un objeto estructurado
    const entries = Array.from(files)
      .filter(([path]) => !path.endsWith("/")) // excluir directorios
      .map(([path, file], index) => {
        const normalized = path.replace(/\\/g, "/").replace(/^\.\//, "");
        const parts = normalized.split("/");
        const name = parts.pop() ?? normalized;
        const folder = parts.join("/"); // "" si está en la raíz

        return {
          index,
          path: normalized,
          folder,
          name,
          size: file.size, // bytes (File.size)
        };
      });

    // 2. Ordenar (opcional, pero útil para paginación estable)
    entries.sort((a, b) => {
      const aVal = a[SortBy];
      const bVal = b[SortBy];
      const cmp =
        typeof aVal === "number" && typeof bVal === "number"
          ? aVal - bVal
          : String(aVal).localeCompare(String(bVal));
      return SortOrder === "asc" ? cmp : -cmp;
    });

    // 3. Paginar
    const total = entries.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / PageSize);
    const start = (Page - 1) * PageSize;
    const items = entries.slice(start, start + PageSize);

    return {
      statusCode: 200,
      body: {
        Items: items,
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
