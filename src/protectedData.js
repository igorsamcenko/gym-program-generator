// Version 1 fixes the KDF parameters, so imported files cannot choose the work factor.
export const FILE_TYPE = 'training-backup-aes-gcm-v1';
const encode = new TextEncoder();
function base64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 16384) text += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(text);
}
const decode = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

async function keyFor(password, salt) {
  const material = await crypto.subtle.importKey('raw', encode.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt','decrypt']);
}

export async function protect(data, password) {
  if (password.length < 12) throw new Error('Потрібно щонайменше 12 символів.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFor(password, salt), encode.encode(JSON.stringify(data)));
  return { type: FILE_TYPE, salt: base64(salt), iv: base64(iv), data: base64(new Uint8Array(cipher)) };
}

export async function unprotect(file, password) {
  try {
    if (file.type !== FILE_TYPE || file.salt.length !== 24 || file.iv.length !== 16 || typeof file.data !== 'string') throw new Error();
    const iv = decode(file.iv), salt = decode(file.salt);
    if (salt.length !== 16 || iv.length !== 12) throw new Error();
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await keyFor(password, salt), decode(file.data));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new Error('Неправильний пароль або пошкоджені дані.'); }
}
