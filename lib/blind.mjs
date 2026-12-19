// Blind RSA signatures (Chaum), full-domain-hash variant, on BigInt. Isomorphic.
//
// Why: the chair must check that a person owns apartment N (documents) and give that
// apartment exactly one voting pass, without learning which token the pass is for.
//   owner:  m = FDH(token);  pick random r;  send  m · r^e  mod n   (looks random)
//   chair:  checks the apartment, signs the blinded value once:  (m · r^e)^d = m^d · r
//   owner:  divides by r  ->  s = m^d, a normal signature on the token
// Later the owner hands in (token, s) without saying who they are. The chair can check
// s is its own signature but cannot tell which apartment it signed it for.
//
// Prototype quality: textbook RSA-FDH blinding, not the audited RFC 9474 (RSA-PSS) suite.

import { H, b64u } from './protocol.mjs';

export function bytesToBig(b) { let x = 0n; for (const v of b) x = (x << 8n) | BigInt(v); return x; }
export function bigToBytes(x, len) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) { out[i] = Number(x & 255n); x >>= 8n; }
  if (x !== 0n) throw new Error('number too large');
  return out;
}
export function modpow(b, e, m) {
  let r = 1n; b %= m;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}
export function modinv(a, m) {
  let [r0, r1] = [((a % m) + m) % m, m]; let [s0, s1] = [1n, 0n];
  while (r1 !== 0n) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  if (r0 !== 1n) throw new Error('not invertible');
  return ((s0 % m) + m) % m;
}
const byteLen = (n) => Math.ceil(n.toString(16).length / 2);

function randomBelow(n) {
  const b = new Uint8Array(byteLen(n) + 32);
  globalThis.crypto.getRandomValues(b);
  return bytesToBig(b) % n;
}

/** Public key in a compact, URL-safe form. */
export const encodePub = ({ n, e }) => ({ n: b64u.enc(bigToBytes(n, byteLen(n))), e: Number(e) });
export const decodePub = ({ n, e }) => ({ n: bytesToBig(b64u.dec(n)), e: BigInt(e) });
export const encodeInt = (x, pub) => b64u.enc(bigToBytes(x, byteLen(pub.n)));
export const decodeInt = (s) => bytesToBig(b64u.dec(s));

/** Full-domain hash of a token into Z_n, bound to the poll. */
export function fdh(pollId, token, n) {
  const want = byteLen(n) + 32;
  const out = new Uint8Array(Math.ceil(want / 32) * 32);
  for (let i = 0; i * 32 < want; i++) out.set(H('fdh', pollId, token, i), i * 32);
  return bytesToBig(out.subarray(0, want)) % n;
}

/** Owner side. Returns { blinded, r } — keep r, send only `blinded`. */
export function blind(pub, pollId, token) {
  const m = fdh(pollId, token, pub.n);
  for (;;) {
    const r = randomBelow(pub.n);
    if (r < 2n) continue;
    try { modinv(r, pub.n); } catch { continue; }
    return { blinded: (m * modpow(r, pub.e, pub.n)) % pub.n, r };
  }
}

/** Chair side: signs whatever it is given. Call once per verified apartment. */
export function signBlinded(priv, blinded) {
  if (blinded <= 1n || blinded >= priv.n) throw new Error('blinded value out of range');
  // CRT would be faster; plain exponentiation is fine at this scale.
  return modpow(blinded, priv.d, priv.n);
}

/** Owner side: strip r and check the chair really signed. */
export function unblind(pub, pollId, token, blindSig, r) {
  const s = (blindSig * modinv(r, pub.n)) % pub.n;
  if (!verifyPass(pub, pollId, token, s)) throw new Error('the chair returned an invalid signature');
  return s;
}

export function verifyPass(pub, pollId, token, s) {
  if (typeof s !== 'bigint' || s <= 0n || s >= pub.n) return false;
  return modpow(s, pub.e, pub.n) === fdh(pollId, token, pub.n);
}

/** Node only: a fresh RSA-2048 key per poll. */
export async function generateKey() {
  const { generateKeyPairSync } = await import('node:crypto');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicExponent: 65537 });
  const j = privateKey.export({ format: 'jwk' });
  const big = (s) => bytesToBig(b64u.dec(s));
  return { n: big(j.n), e: big(j.e), d: big(j.d) };
}
export const encodePriv = ({ n, e, d }) => ({ n: b64u.enc(bigToBytes(n, byteLen(n))), e: Number(e), d: b64u.enc(bigToBytes(d, byteLen(n))) });
export const decodePriv = ({ n, e, d }) => ({ n: bytesToBig(b64u.dec(n)), e: BigInt(e), d: bytesToBig(b64u.dec(d)) });
