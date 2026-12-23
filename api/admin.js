import { randomBytes, createHash, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { normalizePhotos, nextPhotoSlot } from "../lib/photo-slots.js";
import { CARD_IDS, CARD_IMAGES_PATH, cardImagePath } from "../lib/card-images.js";
import { STATIC_NICHES, STATIC_VIDEOS } from "../public/static-videos.js";
import { HOME_TOPICS, videoDestination } from "../lib/video-topics.js";
import { promisify } from "node:util";
import { deleteBlob, readBlob, readJson, writeBytes, writeJson, StorageUnavailableError } from "../lib/blob-store.js";

const scrypt = promisify(scryptCallback);
const OWNER_NAME = "Yohana Gomes";
const SESSION_COOKIE = "yohana_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SETUP_TTL_MS = 2 * 60 * 60 * 1000;
const CHUNK_SIZE = 3 * 1024 * 1024;
const NICHES_PATH = "admin/video-niches.json";
const MIME_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ACCOUNT_PATH = "admin/owner-account.json";
const VIDEOS_PATH = "admin/videos.json";
const UPLOAD_PATH = "admin/active-upload.json";
const SESSION_EPOCH_PATH = "admin/session-epoch.json";
const PHOTOS_PATH = "admin/photos.json";
const PHOTO_UPLOAD_PATH = "admin/photo-upload.json";
const PHOTOGRAPHER_PROFILE_PATH = "admin/photographer-profile.json";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function cookieOptions(request, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function cookieValue(request, name) {
  const part = request.headers.get("cookie")?.split(";").map((value) => value.trim())
    .find((value) => value.startsWith(`${name}=`));
  return part ? part.slice(name.length + 1) : null;
}

function setupKeyMatches(candidate) {
  const expected = process.env.ADMIN_SETUP_KEY || "";
  if (expected.length < 32 || typeof candidate !== "string") return false;
  const expectedBytes = Buffer.from(expected);
  const candidateBytes = Buffer.from(candidate);
  return expectedBytes.length === candidateBytes.length && timingSafeEqual(expectedBytes, candidateBytes);
}

async function derivePassword(password, salt) {
  return Buffer.from(await scrypt(password, salt, 64, {
    N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024,
  }));
}

function clientAddress(request) {
  return request.headers.get("x-real-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

async function checkLoginThrottle(request) {
  const key = `admin/login-rate/${sha256(clientAddress(request))}.json`;
  const value = await readJson(key);
  if (value?.until > Date.now() && value.count >= 8) {
    throw new ApiError(429, "Muitas tentativas. Aguarde 15 minutos e tente novamente.");
  }
  return key;
}

async function recordLoginFailure(key) {
  const existing = await readJson(key);
  const now = Date.now();
  const current = existing?.until > now ? existing : { count: 0, until: now + 15 * 60 * 1000 };
  await writeJson(key, { count: current.count + 1, until: current.until }, { ttlDays: 1 });
}

async function readEpoch() {
  return (await readJson(SESSION_EPOCH_PATH))?.value || 0;
}

async function startSession(request) {
  const token = randomBytes(32).toString("base64url");
  await writeJson(`admin/sessions/${sha256(token)}.json`, {
    owner: OWNER_NAME,
    epoch: await readEpoch(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  }, { allowOverwrite: false, ttlDays: 7 });
  return json({ ok: true, owner: OWNER_NAME }, 200, {
    "Set-Cookie": `${SESSION_COOKIE}=${token}; ${cookieOptions(request, SESSION_TTL_MS / 1000)}`,
  });
}

async function getSession(request) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const key = `admin/sessions/${sha256(token)}.json`;
  const session = await readJson(key);
  if (!session) return null;
  if (session.expiresAt <= Date.now() || session.epoch !== await readEpoch()) {
    await deleteBlob(key);
    return null;
  }
  return { key, session };
}

async function requireSession(request) {
  const active = await getSession(request);
  if (!active) throw new ApiError(401, "Sua sessão expirou. Entre novamente.");
  return active;
}

function cleanFileName(value) {
  return String(value || "video").replace(/[\\/\u0000-\u001f]/g, "_").slice(0, 120);
}

function acceptedVideoType(type, filename) {
  if (MIME_TYPES.has(type)) return type;
  const extension = String(filename || "").toLowerCase().split(".").pop();
  if (extension === "mp4" || extension === "m4v") return "video/mp4";
  if (extension === "webm") return "video/webm";
  if (extension === "mov") return "video/quicktime";
  return null;
}

function normalizeInstagramProfile(value) {
  const input = typeof value === "string" ? value.trim() : "";
  if (!input) return "";
  let handle = input;
  if (input.startsWith("@")) handle = input.slice(1);
  else if (/^(https?:\/\/)?(www\.)?instagram\.com\//i.test(input)) {
    try {
      const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
      if (!new Set(["instagram.com", "www.instagram.com"]).has(url.hostname.toLowerCase())) return null;
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length !== 1) return null;
      handle = parts[0].replace(/^@/, "");
    } catch {
      return null;
    }
  }
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null;
  return `https://www.instagram.com/${handle}/`;
}

function chunkPath(uploadId, index) {
  return `videos/chunks/${uploadId}/${index}.part`;
}

function photoChunkPath(uploadId, index) {
  return `photos/chunks/${uploadId}/${index}.part`;
}

async function deleteChunks(uploadId, count) {
  if (!uploadId || !Number.isInteger(count)) return;
  for (let start = 0; start < count; start += 20) {
    await Promise.allSettled(Array.from(
      { length: Math.min(20, count - start) },
      (_, offset) => deleteBlob(chunkPath(uploadId, start + offset)),
    ));
  }
}

async function readVideos() {
  const stored = await readJson(VIDEOS_PATH);
  const legacyVideo = Array.isArray(stored) ? null : await readJson("admin/current-video.json");
  const videos = Array.isArray(stored) ? stored : legacyVideo ? [{ ...legacyVideo, title: legacyVideo.title || legacyVideo.name }] : [];
  const ids = new Set(videos.map(video => video.id));
  const niches = await readNiches();
  const defaults = STATIC_VIDEOS.map(video => {
    const targetId = video.collectionId.slice(6);
    const preset = STATIC_NICHES.find(niche => niche.id === targetId);
    const target = niches.find(niche => niche.id === targetId)
      || niches.find(niche => preset && niche.name.trim().toLowerCase() === preset.name.toLowerCase());
    return target ? { ...video, collectionId: "niche:" + target.id } : video;
  });
  return [...videos, ...defaults.filter(video => !ids.has(video.id))].filter(video => !video.deleted);
}

async function writeVideos(videos, deletedId = "") {
  const stored = await readJson(VIDEOS_PATH);
  const tombstones = Array.isArray(stored) ? stored.filter(video => video.deleted) : [];
  if (STATIC_VIDEOS.some(video => video.id === deletedId)) tombstones.push({ id: deletedId, deleted: true });
  await writeJson(VIDEOS_PATH, [...videos, ...tombstones]);
}

async function readNiches() {
  const stored = await readJson(NICHES_PATH);
  if (Number.isInteger(stored?.seedVersion) && stored.seedVersion >= 2 && Array.isArray(stored.items)) {
    const niches = [...stored.items];
    const introduced = {
      "preset-beauty-aesthetics": 3,
      "preset-experiences": 3,
      "preset-fitness-wellness": 4,
      "preset-nutrition-supplements": 5,
      "preset-fashion-accessories": 6,
      "preset-technology": 7,
      "preset-health": 7,
    };
    for (const preset of STATIC_NICHES) {
      if ((introduced[preset.id] || 0) <= stored.seedVersion) continue;
      if (!niches.some(niche => niche.id === preset.id || niche.name.trim().toLowerCase() === preset.name.toLowerCase())) niches.push(preset);
    }
    return niches;
  }
  const niches = Array.isArray(stored) ? [...stored] : Array.isArray(stored?.items) ? [...stored.items] : [];
  const defaults = [
    { id: "preset-technology", name: "Technology" },
    { id: "preset-experiences", name: "Experiences & Gastronomy" },
    { id: "preset-health", name: "Health & Personal Care" },
    { id: "preset-pets", name: "Pets & Animal Care" },
    ...STATIC_NICHES,
  ];
  for (const niche of defaults) {
    if (!niches.some(n => n.id === niche.id || n.name.trim().toLowerCase() === niche.name.toLowerCase())) niches.push(niche);
  }
  return niches;
}

async function writeNiches(niches) {
  await writeJson(NICHES_PATH, { items: niches, seedVersion: 7 });
}

async function validDestination(id) {
  if (typeof id !== "string") return false;
  if (HOME_TOPICS.some(topic => id === `home:${topic.id}`)) return true;
  if (!id.startsWith("niche:")) return false;
  return (await readNiches()).some(niche => niche.id === id.slice(6));
}

async function readPhotos() {
  return normalizePhotos(await readJson(PHOTOS_PATH));
}

async function handleGet(request, action) {
  if (action === "public-status") {
    try {
      const videos = await readVideos();
      const niches = await readNiches();
      return json({
        videos: videos.map(({ id, title, updatedAt, collectionId, src }) => ({ id, title, updatedAt, src, collectionId: collectionId || "home:intro" })),
        niches, homeTopics: HOME_TOPICS, cardImages: await readJson(CARD_IMAGES_PATH) || {},
      });
    } catch (error) {
      if (!(error instanceof StorageUnavailableError)) throw error;
      return json({ videos: STATIC_VIDEOS, niches: STATIC_NICHES, homeTopics: HOME_TOPICS, cardImages: {}, storageAvailable: false });
    }
  }
  if (action === "status") {
    const account = await readJson(ACCOUNT_PATH);
    const active = await getSession(request);
    const result = {
      owner: OWNER_NAME,
      setupRequired: !account,
      setupConfigured: (process.env.ADMIN_SETUP_KEY || "").length >= 32,
      authenticated: Boolean(active),
    };
    if (active) {
      result.cardImages = await readJson(CARD_IMAGES_PATH) || {};
      result.videos = await readVideos();
      result.niches = await readNiches();
      result.homeTopics = HOME_TOPICS;
      result.photos = await readPhotos();
      result.photographerInstagram = (await readJson(PHOTOGRAPHER_PROFILE_PATH))?.instagram || "";
    }
    return json(result);
  }
  throw new ApiError(404, "Ação desconhecida.");
}

async function handlePost(request, action) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "Não consegui ler os dados enviados.");
  }

  if (action === "setup") {
    if (await readJson(ACCOUNT_PATH)) throw new ApiError(409, "A conta já foi configurada.");
    if (!setupKeyMatches(body.setupKey)) {
      throw new ApiError(403, "Código inicial incorreto ou não configurado na Vercel.");
    }
    if (typeof body.password !== "string" || body.password.length < 12 || body.password.length > 256) {
      throw new ApiError(400, "Use uma senha com pelo menos 12 caracteres.");
    }
    const salt = randomBytes(16);
    const hash = await derivePassword(body.password, salt);
    try {
      await writeJson(ACCOUNT_PATH, {
        owner: OWNER_NAME,
        salt: salt.toString("base64url"),
        hash: hash.toString("base64url"),
        createdAt: new Date().toISOString(),
      }, { allowOverwrite: false });
    } catch (error) {
      if (await readJson(ACCOUNT_PATH)) throw new ApiError(409, "A conta já foi configurada.");
      throw error;
    }
    return startSession(request);
  }

  if (action === "login") {
    const throttleKey = await checkLoginThrottle(request);
    const account = await readJson(ACCOUNT_PATH);
    if (!account) throw new ApiError(409, "Configure a conta proprietária primeiro.");
    if (typeof body.password !== "string" || body.password.length > 256) {
      await recordLoginFailure(throttleKey);
      throw new ApiError(401, "Senha incorreta.");
    }
    const actual = await derivePassword(body.password, Buffer.from(account.salt, "base64url"));
    const expected = Buffer.from(account.hash, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      await recordLoginFailure(throttleKey);
      throw new ApiError(401, "Senha incorreta.");
    }
    await deleteBlob(throttleKey);
    return startSession(request);
  }

  if (action === "logout") {
    const active = await getSession(request);
    if (active) await deleteBlob(active.key);
    return json({ ok: true }, 200, {
      "Set-Cookie": `${SESSION_COOKIE}=; ${cookieOptions(request, 0)}`,
    });
  }

  if (action === "reset-account") {
    await requireSession(request);
    const account = await readJson(ACCOUNT_PATH);
    if (!account) throw new ApiError(409, "A conta já está no primeiro acesso.");
    if (!setupKeyMatches(body.setupKey)) {
      throw new ApiError(403, "O código inicial não está configurado ou está incorreto.");
    }
    if (typeof body.password !== "string" || body.password.length > 256) {
      throw new ApiError(401, "Confirme sua senha atual para continuar.");
    }
    const actual = await derivePassword(body.password, Buffer.from(account.salt, "base64url"));
    const expected = Buffer.from(account.hash, "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new ApiError(401, "A senha atual está incorreta.");
    }
    await writeJson(SESSION_EPOCH_PATH, { value: (await readEpoch()) + 1 });
    await deleteBlob(ACCOUNT_PATH);
    return json({ ok: true }, 200, {
      "Set-Cookie": `${SESSION_COOKIE}=; ${cookieOptions(request, 0)}`,
    });
  }

  if (action === "photographer-profile-update") {
    await requireSession(request);
    const instagram = normalizeInstagramProfile(body.instagram);
    if (instagram === null) throw new ApiError(400, "Informe um @ do Instagram ou um link de perfil válido.");
    await writeJson(PHOTOGRAPHER_PROFILE_PATH, { instagram, updatedAt: new Date().toISOString() });
    return json({ ok: true, instagram });
  }

  if (action === "card-image-update" || action === "card-image-reset") {
    await requireSession(request);
    if (!CARD_IDS.includes(body.cardId)) throw new ApiError(400, "Cartão inválido.");
    const images = await readJson(CARD_IMAGES_PATH) || {};
    const previous = images[body.cardId];
    if (action === "card-image-reset") {
      delete images[body.cardId];
    } else {
      if (typeof body.jpeg !== "string" || body.jpeg.length > 3400000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.jpeg)) {
        throw new ApiError(400, "Imagem recortada inválida ou muito grande.");
      }
      const bytes = Buffer.from(body.jpeg, "base64");
      if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
        throw new ApiError(400, "Envie uma imagem JPEG válida.");
      }
      const fileId = randomBytes(18).toString("base64url");
      await writeBytes(cardImagePath(fileId), bytes, "image/jpeg");
      images[body.cardId] = { fileId, version: fileId };
    }
    await writeJson(CARD_IMAGES_PATH, images);
    if (previous?.fileId) await deleteBlob(cardImagePath(previous.fileId)).catch(() => {});
    return json({ ok: true, cardImages: images });
  }

  if (action === "niche-create") {
    await requireSession(request);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) throw new ApiError(400, "Informe um nome para o nicho.");
    const niches = await readNiches();
    if (niches.some(n => n.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) {
      throw new ApiError(409, "Já existe um nicho com esse nome.");
    }
    niches.push({ id: randomBytes(18).toString("base64url"), name });
    await writeNiches(niches);
    return json({ ok: true, niches });
  }

  if (action === "niche-rename") {
    await requireSession(request);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) throw new ApiError(400, "Informe um nome para o nicho.");
    const niches = await readNiches();
    if (!niches.some(n => n.id === body.id)) throw new ApiError(404, "Nicho não encontrado.");
    if (niches.some(n => n.id !== body.id && n.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) {
      throw new ApiError(409, "Já existe um nicho com esse nome.");
    }
    if (STATIC_NICHES.some(preset => preset.id === body.id || preset.name.toLowerCase() === niches.find(n => n.id === body.id)?.name.trim().toLowerCase())) {
      await writeVideos(await readVideos());
    }
    const updated = niches.map(n => n.id === body.id ? { ...n, name } : n);
    await writeNiches(updated);
    return json({ ok: true, niches: updated });
  }

  if (action === "niche-delete") {
    await requireSession(request);
    const niches = await readNiches();
    if (!niches.some(n => n.id === body.id)) throw new ApiError(404, "Nicho não encontrado.");
    const videos = await readVideos();
    if (videos.some(v => videoDestination(v) === `niche:${body.id}`)) {
      throw new ApiError(409, "Mova ou remova os vídeos deste nicho antes de excluí-lo.");
    }
    const updated = niches.filter(n => n.id !== body.id);
    await writeNiches(updated);
    return json({ ok: true, niches: updated });
  }

  if (action === "video-move") {
    await requireSession(request);
    if (!await validDestination(body.collectionId)) throw new ApiError(400, "Destino inválido.");
    const videos = await readVideos();
    if (!videos.some(v => v.id === body.id)) throw new ApiError(404, "Vídeo não encontrado.");
    const updated = videos.map(v => v.id === body.id ? { ...v, collectionId: body.collectionId } : v);
    await writeVideos(updated);
    return json({ ok: true, videos: updated });
  }

  if (action === "video-init") {
    await requireSession(request);
    if (!await validDestination(body.collectionId)) throw new ApiError(400, "Selecione um tópico ou nicho válido.");
    const size = Number(body.size);
    const type = acceptedVideoType(body.type, body.name);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!Number.isSafeInteger(size) || size < 1) {
      throw new ApiError(400, "O vídeo precisa ter um tamanho válido e maior que zero.");
    }
    if (!type) throw new ApiError(415, "Envie um vídeo MP4, WebM ou MOV.");
    if (!title) {
      throw new ApiError(400, "Informe um título para este vídeo.");
    }

    const oldUpload = await readJson(UPLOAD_PATH);
    if (oldUpload) await deleteChunks(oldUpload.id, oldUpload.chunkCount);
    const upload = {
      id: randomBytes(18).toString("base64url"), size, type,
      name: cleanFileName(body.name), title, collectionId: body.collectionId,
      chunkCount: Math.ceil(size / CHUNK_SIZE),
      expiresAt: Date.now() + SETUP_TTL_MS,
    };
    await writeJson(UPLOAD_PATH, upload);
    return json({ uploadId: upload.id, chunkSize: CHUNK_SIZE, chunkCount: upload.chunkCount });
  }

  if (action === "video-complete") {
    await requireSession(request);
    const pending = await readJson(UPLOAD_PATH);
    if (!pending || pending.id !== body.uploadId || pending.expiresAt <= Date.now()) {
      throw new ApiError(400, "Este envio expirou. Selecione o vídeo novamente.");
    }
    for (let index = 0; index < pending.chunkCount; index += 1) {
      const chunk = await readBlob(chunkPath(pending.id, index));
      if (!chunk) throw new ApiError(400, "O envio ainda está incompleto. Tente selecionar o vídeo novamente.");
      await chunk.stream?.cancel();
    }
    const videos = await readVideos();
    if (!await validDestination(pending.collectionId || "home:intro")) throw new ApiError(409, "O destino deste vídeo foi removido.");
    const video = {
      id: pending.id, title: pending.title, size: pending.size, type: pending.type, collectionId: pending.collectionId || "home:intro",
      name: pending.name, chunkCount: pending.chunkCount, updatedAt: new Date().toISOString(),
    };
    const updatedVideos = [...videos, video];
    await writeVideos(updatedVideos);
    await deleteBlob("admin/current-video.json");
    await deleteBlob(UPLOAD_PATH);
    return json({ ok: true, videos: updatedVideos });
  }

  if (action === "video-delete") {
    await requireSession(request);
    const videoId = typeof body.id === "string" ? body.id : "";
    if (!videoId) throw new ApiError(400, "Selecione o vídeo que deseja remover.");
    const videos = await readVideos();
    const video = videos.find((item) => item.id === videoId);
    if (!video) throw new ApiError(404, "Este vídeo não está mais na lista.");
    const updatedVideos = videos.filter((item) => item.id !== videoId);
    await writeVideos(updatedVideos, videoId);
    await deleteBlob("admin/current-video.json");
    if (!video.static) await deleteChunks(video.id, video.chunkCount);
    return json({ ok: true, videos: updatedVideos });
  }

  if (action === "photo-init") {
    await requireSession(request);
    const photos = await readPhotos();
    const slot = nextPhotoSlot(photos);
    const size = Number(body.size);
    const type = String(body.type || "").toLowerCase();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (!Number.isSafeInteger(size) || size < 1) throw new ApiError(400, "A foto precisa ter um tamanho válido e maior que zero.");
    if (!PHOTO_TYPES.has(type)) throw new ApiError(415, "Envie uma foto JPG, PNG ou WebP.");
    const oldUpload = await readJson(PHOTO_UPLOAD_PATH);
    if (oldUpload) await Promise.allSettled(Array.from({ length: oldUpload.chunkCount }, (_, i) => deleteBlob(photoChunkPath(oldUpload.id, i))));
    const upload = {
      id: randomBytes(18).toString("base64url"), size, type,
      name: cleanFileName(body.name || "foto"), title, description, slot,
      chunkCount: Math.ceil(size / CHUNK_SIZE), expiresAt: Date.now() + SETUP_TTL_MS,
    };
    await writeJson(PHOTO_UPLOAD_PATH, upload);
    return json({ uploadId: upload.id, chunkSize: CHUNK_SIZE, chunkCount: upload.chunkCount });
  }

  if (action === "photo-complete") {
    await requireSession(request);
    const pending = await readJson(PHOTO_UPLOAD_PATH);
    if (!pending || pending.id !== body.uploadId || pending.expiresAt <= Date.now()) throw new ApiError(400, "Este envio expirou. Selecione a foto novamente.");
    for (let index = 0; index < pending.chunkCount; index += 1) {
      const chunk = await readBlob(photoChunkPath(pending.id, index));
      if (!chunk) throw new ApiError(400, "O envio ainda está incompleto. Tente selecionar a foto novamente.");
      const bytes = Buffer.from(await new Response(chunk.stream).arrayBuffer());
      const expectedSize = Math.min(CHUNK_SIZE, pending.size - index * CHUNK_SIZE);
      if (bytes.byteLength !== expectedSize) throw new ApiError(400, "Um bloco da foto ficou incompleto. Selecione-a novamente.");
    }
    const photos = await readPhotos();
    const photo = { id: pending.id, title: pending.title, description: pending.description, slot: nextPhotoSlot(photos), size: pending.size, type: pending.type, name: pending.name, chunkCount: pending.chunkCount, updatedAt: new Date().toISOString() };
    const updatedPhotos = [...photos, photo];
    await writeJson(PHOTOS_PATH, updatedPhotos);
    await deleteBlob(PHOTO_UPLOAD_PATH);
    return json({ ok: true, photos: updatedPhotos });
  }

  if (action === "photo-delete") {
    await requireSession(request);
    const photoId = typeof body.id === "string" ? body.id : "";
    const photos = await readPhotos();
    const photo = photos.find((item) => item.id === photoId);
    if (!photo) throw new ApiError(404, "Esta foto não está mais na lista.");
    const updatedPhotos = photos.filter((item) => item.id !== photoId);
    await writeJson(PHOTOS_PATH, updatedPhotos);
    await Promise.allSettled(Array.from({ length: photo.chunkCount }, (_, i) => deleteBlob(photoChunkPath(photo.id, i))));
    return json({ ok: true, photos: updatedPhotos });
  }

  throw new ApiError(404, "Ação desconhecida.");
}

async function handleChunk(request, url) {
  await requireSession(request);
  const uploadId = url.searchParams.get("uploadId") || "";
  const index = Number(url.searchParams.get("index"));
  if (!/^[A-Za-z0-9_-]{20,30}$/.test(uploadId) || !Number.isInteger(index)) {
    throw new ApiError(400, "Bloco de vídeo inválido.");
  }
  const pending = await readJson(UPLOAD_PATH);
  if (!pending || pending.id !== uploadId || pending.expiresAt <= Date.now()) {
    throw new ApiError(400, "Este envio expirou. Selecione o vídeo novamente.");
  }
  if (index < 0 || index >= pending.chunkCount) throw new ApiError(400, "Bloco de vídeo inválido.");
  const chunk = Buffer.from(await request.arrayBuffer());
  const expectedSize = Math.min(CHUNK_SIZE, pending.size - index * CHUNK_SIZE);
  if (chunk.byteLength !== expectedSize) throw new ApiError(400, "O tamanho de um bloco não confere.");
  await writeBytes(chunkPath(uploadId, index), chunk);
  return json({ ok: true, index });
}

async function handlePhotoChunk(request, url) {
  await requireSession(request);
  const uploadId = url.searchParams.get("uploadId") || "";
  const index = Number(url.searchParams.get("index"));
  if (!/^[A-Za-z0-9_-]{20,30}$/.test(uploadId) || !Number.isInteger(index)) throw new ApiError(400, "Bloco de foto inválido.");
  const pending = await readJson(PHOTO_UPLOAD_PATH);
  if (!pending || pending.id !== uploadId || pending.expiresAt <= Date.now()) throw new ApiError(400, "Este envio expirou. Selecione a foto novamente.");
  if (index < 0 || index >= pending.chunkCount) throw new ApiError(400, "Bloco de foto inválido.");
  const chunk = Buffer.from(await request.arrayBuffer());
  const expectedSize = Math.min(CHUNK_SIZE, pending.size - index * CHUNK_SIZE);
  if (chunk.byteLength !== expectedSize) throw new ApiError(400, "O tamanho de um bloco não confere.");
  await writeBytes(photoChunkPath(uploadId, index), chunk);
  return json({ ok: true, index });
}

export default {
  async fetch(request) {
    try {
      const url = new URL(request.url);
      const action = url.searchParams.get("action");
      if (request.method === "GET") return await handleGet(request, action);
      if (request.method === "POST") return await handlePost(request, action);
      if (request.method === "PUT" && action === "video-chunk") return await handleChunk(request, url);
      if (request.method === "PUT" && action === "photo-chunk") return await handlePhotoChunk(request, url);
      return json({ error: "Método não permitido." }, 405, { Allow: "GET, POST, PUT" });
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.message }, error.status);
      if (error instanceof StorageUnavailableError) {
        console.error("Vercel Blob unavailable", error.cause);
        return json({ error: error.message, code: "STORAGE_UNAVAILABLE" }, 503);
      }
      console.error("Vercel Admin API error", error);
      return json({ error: "O servidor não conseguiu concluir a solicitação." }, 500);
    }
  },
};
