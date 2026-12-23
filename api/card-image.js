import { readBlob, readJson } from "../lib/blob-store.js";
import { CARD_IDS, CARD_IMAGES_PATH, cardImagePath } from "../lib/card-images.js";

export default {
  async fetch(request) {
    if (request.method !== "GET") return new Response(null, { status: 405 });
    const id = new URL(request.url).searchParams.get("id");
    if (!CARD_IDS.includes(id)) return new Response(null, { status: 404 });
    try {
      const images = await readJson(CARD_IMAGES_PATH);
      const entry = images?.[id];
      if (!entry || new URL(request.url).searchParams.get("v") !== entry.version) {
        return new Response(null, { status: 404 });
      }
      const blob = await readBlob(cardImagePath(entry.fileId));
      if (!blob?.stream) return new Response(null, { status: 404 });
      return new Response(blob.stream, { headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      } });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
};
