// Lösenordslås: PBKDF2 + AES-GCM, samma format som i Garmin-appen.
// Budgeten sparas bara krypterad. Lösenordet sparas aldrig.
const DATA = 'mandagsplanen.enc', PLAIN = 'mandagsplanen', ITER = 600_000;
const enc = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const dec = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let key = null, salt = null, iter = ITER, queue = Promise.resolve();

async function derive(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function open(blob, k) {
  const b = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: dec(blob.iv) }, k, dec(blob.ct));
  return JSON.parse(new TextDecoder().decode(b));
}
const read = () => JSON.parse(localStorage.getItem(DATA));
export const exists = () => localStorage.getItem(DATA) !== null;
export const oldData = () => { try { return JSON.parse(localStorage.getItem(PLAIN)); } catch { return null; } };

export async function create(password, data) {
  salt = crypto.getRandomValues(new Uint8Array(16)); iter = ITER;
  key = await derive(password, salt, iter);
  await save(data);
  localStorage.removeItem(PLAIN);
}
export async function unlock(password, blob = read()) {
  const s = dec(blob.salt), k = await derive(password, s, blob.iter);
  const data = await open(blob, k);       // kastar fel om lösenordet är fel
  key = k; salt = s; iter = blob.iter;
  return data;
}
// Sparar i tur och ordning så att en äldre ändring aldrig skriver över en nyare.
export function save(data) {
  const text = JSON.stringify(data);
  const job = queue.then(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
    localStorage.setItem(DATA, JSON.stringify({ v: 1, iter, salt: enc(salt), iv: enc(iv), ct: enc(ct) }));
  });
  queue = job.catch(() => {});
  return job;
}
export const reread = () => open(read(), key);
export async function backup() { await queue; return localStorage.getItem(DATA); }
export function parseBackup(text) {
  const b = JSON.parse(text);
  if (b.v !== 1 || !b.salt || !b.iv || !b.ct || !(b.iter > 0 && b.iter <= 5e6)) throw new Error('format');
  return b;
}

// "Håll mig inloggad": nyckeln läggs i IndexedDB och går inte att läsa ut som text.
function store(mode, fn) {
  return new Promise((ok, no) => {
    const r = indexedDB.open('mandagsplanen', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('k');
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction('k', mode), q = fn(t.objectStore('k'));
      t.oncomplete = () => { r.result.close(); ok(q.result); }; t.onerror = t.onabort = () => no(t.error);
    };
  });
}
export const remember = () => store('readwrite', s => s.put(key, 'key'));
export const forget = () => store('readwrite', s => s.delete('key'));
export async function resume() {
  const k = await store('readonly', s => s.get('key'));
  if (!k) return null;
  const blob = read(), data = await open(blob, k);
  key = k; salt = dec(blob.salt); iter = blob.iter;
  return data;
}
