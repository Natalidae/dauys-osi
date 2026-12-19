// Dauys voting protocol, version 1 ("DAU1"). Isomorphic: runs in Node and in the
// owner's browser (the secret is generated on the owner's phone, never on the server).
//
//   POLL   chair publishes the question, options, number of units (apartments),
//          quorum and the voting window (in blocks) on the public ledger.
//   PASS   each owner makes a secret k on their own device. The chair checks ownership
//          the usual way (documents) and gives that apartment ONE blind signature
//          (see blind.mjs) on token = H(pollId, k), without seeing the token.
//          Later the owner hands in (token, signature) anonymously. So the chair knows
//          which apartments took part, but not which token belongs to which apartment.
//   REG    the chair publishes the Merkle root of all tokens + a bitmap of the
//          apartments that got a pass. Voting is open until REG height + window.
//          Each owner's app checks that their token is in the register; nobody can
//          add a ghost token without pushing a real owner's token out.
//   VOTE   the owner sends a shielded memo (k, choice, Merkle proof) to the poll's
//          ballot box address. Encrypted: nobody sees ballots before the close.
//          The first valid ballot per token counts; it cannot be overwritten.
//   CLOSE  after the deadline block, the chair publishes the tally and the ballot
//          box viewing key. Anyone recounts; each owner checks their own ballot.

import { sha256 } from '@noble/hashes/sha2.js';

export const VERSION = 'DAU1';
export const MAX_MEMO_BYTES = 512;
export const MAX_UNITS = 400;
export const MAX_OPTIONS = 4;

const te = new TextEncoder();

// ---------- bytes ----------

function u32(n) {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff) throw new Error(`bad integer ${n}`);
  return new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
}
function asBytes(x) {
  if (x instanceof Uint8Array) return x;
  if (typeof x === 'string') return te.encode(x);
  if (typeof x === 'number') return u32(x);
  throw new Error('unsupported hash input');
}

/** Domain-separated, length-prefixed SHA-256. */
export function H(label, ...parts) {
  const h = sha256.create();
  const tag = te.encode(`${VERSION}/${label}`);
  h.update(u32(tag.length)).update(tag);
  for (const p of parts) { const b = asBytes(p); h.update(u32(b.length)).update(b); }
  return h.digest();
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const b64u = {
  enc(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
      if (i + 2 < bytes.length) out += B64[n & 63];
    }
    return out;
  },
  dec(s) {
    if (typeof s !== 'string' || !/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new Error('bad base64url');
    const out = [];
    let buf = 0; let bits = 0;
    for (const c of s) { buf = (buf << 6) | B64.indexOf(c); bits += 6; if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); } }
    return new Uint8Array(out);
  },
};
export const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
export function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
function compareBytes(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

export function randomSecret() {
  const k = new Uint8Array(32);
  globalThis.crypto.getRandomValues(k);
  return k;
}

// ---------- poll ----------

export function normalizePoll(p) {
  const pollId = String(p.pollId ?? '');
  if (!/^[a-z0-9]{6,16}$/.test(pollId)) throw new Error('pollId must be 6-16 lowercase letters or digits');
  const question = String(p.question ?? '').trim();
  if (question.length < 3 || question.length > 200 || /[|\n\r]/.test(question)) throw new Error('question must be 3-200 characters without "|"');
  const options = (p.options ?? []).map((o) => String(o).trim());
  if (options.length < 2 || options.length > MAX_OPTIONS) throw new Error(`a poll needs 2-${MAX_OPTIONS} options`);
  if (options.some((o) => !o || o.length > 40 || /[|\n\r]/.test(o))) throw new Error('each option must be 1-40 characters without "|"');
  const units = Number(p.units);
  if (!Number.isInteger(units) || units < 2 || units > MAX_UNITS) throw new Error(`units must be 2-${MAX_UNITS}`);
  const quorum = Number(p.quorum ?? 50);
  if (!Number.isInteger(quorum) || quorum < 1 || quorum > 100) throw new Error('quorum must be 1-100 percent');
  const window = Number(p.window ?? 8);
  if (!Number.isInteger(window) || window < 2 || window > 10000) throw new Error('voting window must be 2-10000 blocks');
  const building = String(p.building ?? '').trim().slice(0, 60).replace(/[|\n\r]/g, ' ');
  return { pollId, building, question, options, units, quorum, window };
}

// ---------- tokens and register ----------

/** What the owner hands the chair. Reveals nothing about k. */
export function tokenOf(pollId, k) {
  if (!(k instanceof Uint8Array) || k.length !== 32) throw new Error('secret must be 32 bytes');
  return H('token', pollId, k);
}

/** Tokens are sorted, so a leaf's position says nothing about the apartment. */
export function sortTokens(tokens) {
  return [...tokens].sort(compareBytes);
}

const ZERO = new Uint8Array(32);
const node = (l, r) => H('node', l, r);
function levels(leaves) {
  let size = 1;
  while (size < leaves.length) size *= 2;
  let level = [...leaves, ...Array(size - leaves.length).fill(ZERO)];
  const all = [level];
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(node(level[i], level[i + 1]));
    all.push((level = next));
  }
  return all;
}
export function merkleRoot(leaves) { const a = levels(leaves); return a[a.length - 1][0]; }
export function merkleProof(leaves, index) {
  const all = levels(leaves); const proof = []; let i = index;
  for (let d = 0; d < all.length - 1; d++) { proof.push(all[d][i ^ 1]); i >>= 1; }
  return proof;
}
export function verifyMerkle(leaf, index, proof, root) {
  let h = leaf; let i = index;
  for (const s of proof) { h = i & 1 ? node(s, h) : node(h, s); i >>= 1; }
  return equalBytes(h, root);
}

/**
 * Build the published register from the apartments that got a pass and the tokens
 * handed in anonymously. The two lists are NOT paired: nobody knows which is whose.
 */
export function buildRegister(units, issuedUnits, tokens) {
  const bitmap = new Uint8Array(Math.ceil(units / 8));
  for (const unit of issuedUnits) {
    if (!Number.isInteger(unit) || unit < 1 || unit > units) throw new Error(`apartment ${unit} is not in 1..${units}`);
    if (bitmap[(unit - 1) >> 3] & (1 << ((unit - 1) & 7))) throw new Error(`apartment ${unit} registered twice`);
    bitmap[(unit - 1) >> 3] |= 1 << ((unit - 1) & 7);
  }
  const seen = new Set();
  for (const t of tokens) {
    if (!(t instanceof Uint8Array) || t.length !== 32) throw new Error('bad token');
    if (seen.has(hex(t))) throw new Error('duplicate token');
    seen.add(hex(t));
  }
  if (tokens.length > issuedUnits.length) throw new Error(`${tokens.length} tokens but only ${issuedUnits.length} passes`);
  const leaves = sortTokens(tokens);
  return { leaves, root: merkleRoot(leaves), bitmap, count: leaves.length };
}
export function bitmapUnits(bitmap, units) {
  const out = [];
  for (let u = 1; u <= units; u++) if (bitmap[(u - 1) >> 3] & (1 << ((u - 1) & 7))) out.push(u);
  return out;
}

/** The owner's ballot material: proof that token(k) is in the register. */
export function ballotProof(leaves, token) {
  const index = leaves.findIndex((l) => equalBytes(l, token));
  if (index < 0) throw new Error('this token is not in the register');
  return { index, proof: merkleProof(leaves, index) };
}

// ---------- memos ----------
//   DAU1|P|<pollId>|<units>|<quorum>|<window>|{"b":building,"q":question,"o":[options]}
//   DAU1|R|<pollId>|<count>|<root>|<bitmap>
//   DAU1|B|<pollId>|<k>|<choice>|<index>|<proof . separated>          (to the ballot box, encrypted)
//   DAU1|X|<pollId>|<counts , separated>|<valid>|<rejected>|<sha256(box viewing key)>
//   DAU1|F|<pollId>|<unit>                                             (fee sponsorship note to an owner)

function sized(text) {
  const n = te.encode(text).length;
  if (n > MAX_MEMO_BYTES) throw new Error(`memo is ${n} bytes, over ${MAX_MEMO_BYTES}`);
  return text;
}
export const memo = {
  poll: (p) => sized([VERSION, 'P', p.pollId, p.units, p.quorum, p.window, JSON.stringify({ b: p.building, q: p.question, o: p.options })].join('|')),
  register: (pollId, count, root, bitmap) => sized([VERSION, 'R', pollId, count, b64u.enc(root), b64u.enc(bitmap)].join('|')),
  ballot: (pollId, k, choice, index, proof) => sized([VERSION, 'B', pollId, b64u.enc(k), choice, index, proof.map(b64u.enc).join('.')].join('|')),
  close: (pollId, counts, valid, rejected, keyHash) => sized([VERSION, 'X', pollId, counts.join(','), valid, rejected, hex(keyHash)].join('|')),
  fee: (pollId, unit) => sized([VERSION, 'F', pollId, unit].join('|')),
};

const int = (s, what) => { if (!/^\d+$/.test(s)) throw new Error(`bad ${what}`); return Number(s); };

export function parseMemo(text) {
  if (typeof text !== 'string' || !text.startsWith(`${VERSION}|`)) return null;
  const f = text.split('|');
  const [, kind, pollId] = f;
  switch (kind) {
    case 'P': {
      if (f.length !== 7) throw new Error('bad POLL memo');
      const j = JSON.parse(f[6]);
      return { kind: 'poll', pollId, poll: normalizePoll({ pollId, units: int(f[3], 'units'), quorum: int(f[4], 'quorum'), window: int(f[5], 'window'), building: j.b, question: j.q, options: j.o }) };
    }
    case 'R':
      if (f.length !== 6) throw new Error('bad REG memo');
      return { kind: 'register', pollId, count: int(f[3], 'count'), root: b64u.dec(f[4]), bitmap: b64u.dec(f[5]) };
    case 'B':
      if (f.length !== 7) throw new Error('bad BALLOT memo');
      return { kind: 'ballot', pollId, k: b64u.dec(f[3]), choice: int(f[4], 'choice'), index: int(f[5], 'index'), proof: f[6] ? f[6].split('.').map(b64u.dec) : [] };
    case 'X':
      if (f.length !== 7 || !/^[0-9a-f]{64}$/.test(f[6])) throw new Error('bad CLOSE memo');
      return { kind: 'close', pollId, counts: f[3].split(',').map((x) => int(x, 'count')), valid: int(f[4], 'valid'), rejected: int(f[5], 'rejected'), keyHash: f[6] };
    case 'F':
      if (f.length !== 4) throw new Error('bad FEE memo');
      return { kind: 'fee', pollId, unit: int(f[3], 'unit') };
    default:
      throw new Error(`unknown DAU1 memo kind ${kind}`);
  }
}

export function keyHash(viewingKey) { return H('boxkey', String(viewingKey).trim()); }

// ---------- counting (pure) ----------

/**
 * Count ballots. Rules: mined after REG and at or before REG height + window; for this poll;
 * k's token is in the register (Merkle proof against root); valid choice; the FIRST
 * ballot per token counts (by height, then order seen), later ones are rejected.
 * @param {{ poll, register, ballots: Array<{ memo, height:number|null, txid:string }> }} input
 */
export function countBallots({ poll, register, registerHeight, ballots }) {
  if (!Number.isInteger(registerHeight)) throw new Error('registerHeight is required');
  const deadline = registerHeight + poll.window;
  const counts = poll.options.map(() => 0);
  const used = new Map();
  const accepted = []; const rejected = [];
  const sorted = ballots.map((b, i) => ({ ...b, i })).sort((a, b) => (a.height ?? Infinity) - (b.height ?? Infinity) || a.i - b.i);
  for (const b of sorted) {
    const m = b.memo;
    const reject = (why) => rejected.push({ txid: b.txid, height: b.height, why });
    if (m.pollId !== poll.pollId) continue;
    if (b.height == null) { reject('not mined'); continue; }
    if (b.height <= registerHeight) { reject('before voting opened'); continue; }
    if (b.height > deadline) { reject(`after the deadline block ${deadline}`); continue; }
    if (!(m.choice >= 0 && m.choice < poll.options.length)) { reject('no such option'); continue; }
    let token;
    try { token = tokenOf(poll.pollId, m.k); } catch { reject('malformed secret'); continue; }
    if (!verifyMerkle(token, m.index, m.proof, register.root)) { reject('token not in the register'); continue; }
    const id = hex(token);
    if (used.has(id)) { reject(`token already voted in ${used.get(id)}`); continue; }
    used.set(id, b.txid);
    counts[m.choice]++;
    accepted.push({ txid: b.txid, height: b.height, choice: m.choice, nullifier: id.slice(0, 16) });
  }
  const valid = accepted.length;
  const turnoutPct = (100 * valid) / poll.units;
  const quorumMet = valid * 100 >= poll.quorum * poll.units;
  const max = Math.max(...counts);
  const leaders = counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
  return {
    deadline, counts, valid, rejected, accepted, turnoutPct, quorumMet,
    winner: quorumMet && leaders.length === 1 && max > valid / 2 ? leaders[0] : null,
  };
}

export const deadlineOf = (poll, registerHeight) => registerHeight + poll.window;
