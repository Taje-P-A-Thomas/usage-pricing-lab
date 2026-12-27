import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
/** @param {string} pw @param {Buffer} salt @returns {Promise<Buffer>} */
const run = (pw, salt) =>
  new Promise((res, rej) => scrypt(pw, salt, 64, { N: 16384 }, (e, k) => (e ? rej(e) : res(k))));
/** @param {string} pw @returns {Promise<string>} */
export async function hashPassword(pw) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${(await run(pw, salt)).toString('hex')}`;
}
/** @param {string} pw @param {unknown} stored @returns {Promise<boolean>} */
export async function verifyPassword(pw, stored) {
  const [, s, h] = String(stored).split('$');
  if (!s || !h) return false;
  const k = await run(pw, Buffer.from(s, 'hex'));
  const hb = Buffer.from(h, 'hex');
  return hb.length === k.length && timingSafeEqual(hb, k);
}
