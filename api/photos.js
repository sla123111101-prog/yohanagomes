import { readBlob, readJson } from "../lib/blob-store.js";

const JSON_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const MAX_PHOTOS = 10;

function json(data, status = 200) {
  return Response.json(data, { status, headers: JSON_HEADERS });
}

export default {
  async fetch(request) {
    if (request.method !== "GET") return json({ error: "Método não permitido." }, 405);
    try {
      const photos = await readJson("admin/photos.json");
      const usedSlots = new Set();
      const list = (Array.isArray(photos) ? photos.slice(0, MAX_PHOTOS) : []).map((photo) => {
        let slot = Number(photo.slot);
        if (!Number.isInteger(slot) || slot < 1 || slot > MAX_PHOTOS || usedSlots.has(slot)) {
          slot = Array.from({ length: MAX_PHOTOS }, (_, index) => index + 1).find((candidate) => !usedSlots.has(candidate));
        }
        usedSlots.add(slot);
        return { ...photo, slot };
      }).sort((left, right) => left.slot - right.slot);
      const id = new URL(request.url).searchParams.get("id");
      if (!id) {
        const profile = await readJson("admin/photographer-profile.json");
        return json({
          photos: list.map(({ id: photoId, slot, title, description, name, updatedAt }) => ({ id: photoId, slot, title, description, name, updatedAt })),
          photographerInstagram: profile?.instagram || "",
        });
      }
      const photo = list.find((item) => item.id === id);
      if (!photo || !/^[A-Za-z0-9_-]{20,30}$/.test(photo.id)) return json({ error: "Foto não encontrada." }, 404);
      let index = 0;
      const stream = new ReadableStream({
        async pull(controller) {
          try {
            if (index >= photo.chunkCount) {
              controller.close();
              return;
            }
            const result = await readBlob(`photos/chunks/${photo.id}/${index}.part`);
            if (!result || result.statusCode !== 200 || !result.stream) {
              controller.error(new Error("Arquivo de foto incompleto."));
              return;
            }
            const bytes = new Uint8Array(await new Response(result.stream).arrayBuffer());
            controller.enqueue(bytes);
            index += 1;
            if (index >= photo.chunkCount) controller.close();
          } catch (error) {
            controller.error(error);
          }
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": photo.type,
          "Content-Length": String(photo.size),
          "Cache-Control": "public, max-age=3600, s-maxage=86400",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      console.error("Photo API error", error);
      return json({ error: "Não foi possível carregar as fotos." }, 500);
    }
  },
};
