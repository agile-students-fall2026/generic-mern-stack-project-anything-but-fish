const storageKey = "abf_guest_settings";
const lifetime = 7 * 24 * 60 * 60 * 1000;

function settingsValue(value) {
  const volume = (number) => Number.isInteger(number) && number >= 0 && number <= 100;
  if (!value || Array.isArray(value) || !volume(value.soundVolume)
    || !volume(value.ambientVolume) || !["en", "zh"].includes(value.language)) return null;
  const { soundVolume, ambientVolume, language } = value;
  return { soundVolume, ambientVolume, language };
}

export function readGuestSettings({ storage, now = Date.now() } = {}) {
  try {
    storage ??= globalThis.localStorage;
    const raw = storage.getItem(storageKey);
    if (raw === null) return null;
    const saved = JSON.parse(raw);
    const settings = settingsValue(saved?.settings);
    if (settings && Number.isFinite(saved.expiresAt) && saved.expiresAt > now) return settings;
  } catch {}
  try { storage?.removeItem(storageKey); } catch {}
  return null;
}

export function writeGuestSettings(settings, { storage, now = Date.now() } = {}) {
  const value = settingsValue(settings);
  if (!value) return false;
  try {
    storage ??= globalThis.localStorage;
    storage.setItem(storageKey, JSON.stringify({ settings: value, expiresAt: now + lifetime }));
    return true;
  } catch { return false; }
}
