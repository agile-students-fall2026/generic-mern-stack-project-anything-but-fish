const guideKeys = ["storyGuideSeen", "mainMenuGuideSeen", "collectionsGuideSeen"];
const lifetime = 7 * 24 * 60 * 60 * 1000;
const storageKey = (seenKey) => `abf_guest_guide_${seenKey}`;

export function readGuestGuide(seenKey, { storage, now = Date.now() } = {}) {
  if (!guideKeys.includes(seenKey)) return false;
  const key = storageKey(seenKey);
  try {
    storage ??= globalThis.localStorage;
    const raw = storage.getItem(key);
    if (raw === null) return false;
    const saved = JSON.parse(raw);
    if (saved?.seen === true && Number.isFinite(saved.expiresAt) && saved.expiresAt > now) return true;
  } catch {}
  try { storage?.removeItem(key); } catch {}
  return false;
}

export function writeGuestGuide(seenKey, { storage, now = Date.now() } = {}) {
  if (!guideKeys.includes(seenKey)) return false;
  try {
    storage ??= globalThis.localStorage;
    storage.setItem(storageKey(seenKey), JSON.stringify({ seen: true, expiresAt: now + lifetime }));
    return true;
  } catch { return false; }
}
