export function nextPhotoSlot(photos) {
  const used = new Set(photos.map(photo => Number(photo.slot)).filter(Number.isSafeInteger));
  let slot = 1;
  while (used.has(slot)) slot++;
  return slot;
}

export function normalizePhotos(photos) {
  if (!Array.isArray(photos)) return [];
  const used = new Set();
  const reserved = new Set(photos.map(p => Number(p.slot)).filter(n => Number.isSafeInteger(n) && n > 0));
  return photos.map(photo => {
    let slot = Number(photo.slot);
    if (!Number.isSafeInteger(slot) || slot < 1 || used.has(slot)) {
      slot = 1;
      while (used.has(slot) || reserved.has(slot)) slot++;
    }
    used.add(slot);
    return { ...photo, slot };
  }).sort((a, b) => a.slot - b.slot);
}
