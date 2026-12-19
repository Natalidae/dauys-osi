// Poll lifecycle on the chair's server.
//   announcing -> registering -> opening -> voting -> counting -> closed
// Every chain step saves its txid before waiting, so a restart never sends a step twice.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { b64u, bitmapUnits, buildRegister, countBallots, hex, keyHash, memo, normalizePoll } from './protocol.mjs';
import { decodeInt, decodePriv, encodeInt, encodePriv, encodePub, generateKey, signBlinded, verifyPass, decodePub } from './blind.mjs';
import { OWNER_TOPUP, createBallotBox, readWithViewingKey, tipHeight } from './chain.mjs';

const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newPollId() {
  const b = new Uint8Array(10); crypto.getRandomValues(b);
  return [...b].map((x) => ID_ALPHABET[x % ID_ALPHABET.length]).join('');
}

export class PollStore {
  constructor(dir) {
    this.dir = join(dir, 'polls'); this.sealed = join(dir, 'sealed');
    mkdirSync(this.dir, { recursive: true }); mkdirSync(this.sealed, { recursive: true, mode: 0o700 });
  }
  list() { return readdirSync(this.dir).filter((f) => f.endsWith('.json')).map((f) => this.get(f.slice(0, -5))); }
  get(id) {
    if (!/^[a-z0-9]{6,16}$/.test(id)) return null;
    const p = join(this.dir, `${id}.json`);
    return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
  }
  save(poll) { atomic(join(this.dir, `${poll.poll.pollId}.json`), JSON.stringify(poll, null, 2)); }
  /** Chair-only material: the blind-signing key and, until the close, the ballot box viewing key. */
  sealedGet(id) { return JSON.parse(readFileSync(join(this.sealed, `${id}.json`), 'utf8')); }
  sealedSave(id, s) { atomic(join(this.sealed, `${id}.json`), JSON.stringify(s), 0o600); }
}
function atomic(path, text, mode) { writeFileSync(`${path}.tmp`, text, mode ? { mode } : undefined); renameSync(`${path}.tmp`, path); }

export function createEngine({ chain, store, log = console.log }) {
  const running = new Map();
  const locks = new Map();
  const withPoll = (id, fn) => {
    const prev = locks.get(id) ?? Promise.resolve();
    const run = prev.then(fn, fn); locks.set(id, run.catch(() => {})); return run;
  };

  async function create(input) {
    const poll = normalizePoll({ ...input, pollId: newPollId() });
    const key = await generateKey();
    const box = await createBallotBox();
    store.sealedSave(poll.pollId, { key: encodePriv(key), boxKey: box.ufvk });
    const rec = {
      poll, state: 'announcing', createdAt: new Date().toISOString(),
      pub: encodePub(key), box: { address: box.address, birthdayHeight: box.birthdayHeight },
      passes: [], tokens: [], tx: {}, heights: {}, error: null,
    };
    store.save(rec);
    log(`[${poll.pollId}] created: ${poll.question}`);
    drive(poll.pollId);
    return rec;
  }

  /** Chair, after checking documents: one blind signature per apartment. */
  function issuePass(id, unit, blindedB64) {
    return withPoll(id, async () => {
      const rec = store.get(id);
      if (!rec) throw httpError(404, 'no such poll');
      if (rec.state !== 'registering') throw httpError(409, 'passes are given out only while registration is open');
      if (!Number.isInteger(unit) || unit < 1 || unit > rec.poll.units) throw httpError(400, `apartment must be 1..${rec.poll.units}`);
      if (rec.passes.includes(unit)) throw httpError(409, `apartment ${unit} already has a pass`);
      const priv = decodePriv(store.sealedGet(id).key);
      const blindSig = signBlinded(priv, decodeInt(blindedB64));
      rec.passes.push(unit); rec.passes.sort((a, b) => a - b);
      store.save(rec);
      return { blindSig: encodeInt(blindSig, priv) };
    });
  }

  /** Anonymous: whoever holds a valid pass hands in their token. No apartment number. */
  function enroll(id, tokenB64, sigB64) {
    return withPoll(id, async () => {
      const rec = store.get(id);
      if (!rec) throw httpError(404, 'no such poll');
      if (rec.state !== 'registering') throw httpError(409, 'registration is closed');
      const token = b64u.dec(tokenB64);
      if (token.length !== 32) throw httpError(400, 'bad token');
      if (!verifyPass(decodePub(rec.pub), id, token, decodeInt(sigB64))) throw httpError(403, 'this pass was not signed by the chair');
      if (rec.tokens.includes(tokenB64)) return { already: true, count: rec.tokens.length };
      if (rec.tokens.length >= rec.passes.length) throw httpError(409, 'more tokens than passes');
      rec.tokens.push(tokenB64); rec.tokens.sort();
      store.save(rec);
      return { count: rec.tokens.length };
    });
  }

  function open(id) {
    return withPoll(id, async () => {
      const rec = store.get(id);
      if (!rec) throw httpError(404, 'no such poll');
      if (rec.state !== 'registering') throw httpError(409, `poll is ${rec.state}`);
      if (rec.tokens.length < 1) throw httpError(409, 'nobody has registered yet');
      // A pass whose token never arrived would be a free slot the chair could fill.
      if (rec.tokens.length !== rec.passes.length) throw httpError(409, `${rec.passes.length - rec.tokens.length} pass(es) given out but no token handed in yet`);
      const reg = buildRegister(rec.poll.units, rec.passes, rec.tokens.map((t) => b64u.dec(t)));
      rec.register = { count: reg.count, root: b64u.enc(reg.root), bitmap: b64u.enc(reg.bitmap), leaves: reg.leaves.map(b64u.enc) };
      rec.state = 'opening';
      store.save(rec);
      drive(id);
      return rec;
    });
  }

  async function step(id) {
    const rec = store.get(id);
    const ledger = await chain.address('ledger');
    switch (rec.state) {
      case 'announcing': {
        if (!rec.tx.poll) {
          const outputs = [{ to: ledger, memo: memo.poll(rec.poll) }];
          // Fee money for the demo phones that run low, in the same transaction.
          for (let n = 1; n <= Math.min(chain.ownerCount, rec.poll.units); n++) {
            const b = await chain.balance(`owner-${n}`);
            if (!b || b.zat < OWNER_TOPUP / 2n) outputs.push({ to: await chain.address(`owner-${n}`), amount: OWNER_TOPUP, memo: memo.fee(rec.poll.pollId, n) });
          }
          rec.tx.poll = await chain.send('chair', outputs, `dauys-${id}-poll`);
          store.save(rec);
          log(`[${id}] POLL sent ${rec.tx.poll}`);
        }
        rec.heights.poll = await chain.waitMined(rec.tx.poll);
        rec.state = 'registering';
        store.save(rec);
        log(`[${id}] POLL mined at ${rec.heights.poll}; registration open`);
        return false;
      }
      case 'registering':
        return false; // waits for the chair's "open voting"
      case 'opening': {
        if (!rec.tx.register) {
          const r = rec.register;
          rec.tx.register = await chain.send('chair', [{ to: ledger, memo: memo.register(id, r.count, b64u.dec(r.root), b64u.dec(r.bitmap)) }], `dauys-${id}-reg`);
          store.save(rec);
          log(`[${id}] REGISTER sent ${rec.tx.register}`);
        }
        rec.heights.register = await chain.waitMined(rec.tx.register);
        rec.heights.deadline = rec.heights.register + rec.poll.window;
        rec.state = 'voting';
        store.save(rec);
        log(`[${id}] voting open: blocks ${rec.heights.register + 1}..${rec.heights.deadline}`);
        return true;
      }
      case 'voting': {
        const tip = await tipHeight();
        if (tip <= rec.heights.deadline) { await sleep(20_000); return true; }
        rec.state = 'counting';
        store.save(rec);
        return true;
      }
      case 'counting': {
        const boxKey = store.sealedGet(id).boxKey;
        if (!rec.tx.close) {
          // Count exactly the way any auditor will: a fresh wallet holding only the box viewing key.
          const ballots = (await readWithViewingKey(boxKey, rec.box.birthdayHeight)).filter((b) => b.memo.kind === 'ballot');
          const register = { root: b64u.dec(rec.register.root) };
          const t = countBallots({ poll: rec.poll, register, registerHeight: rec.heights.register, ballots });
          rec.tally = { counts: t.counts, valid: t.valid, rejected: t.rejected, accepted: t.accepted, turnoutPct: t.turnoutPct, quorumMet: t.quorumMet, winner: t.winner };
          rec.tx.close = await chain.send('chair', [{ to: ledger, memo: memo.close(id, t.counts, t.valid, t.rejected.length, keyHash(boxKey)) }], `dauys-${id}-close`);
          store.save(rec);
          log(`[${id}] CLOSE sent ${rec.tx.close}: ${t.counts.join('/')}`);
        }
        rec.heights.close = await chain.waitMined(rec.tx.close);
        rec.boxKey = boxKey; // published only now
        rec.state = 'closed';
        store.save(rec);
        log(`[${id}] closed at ${rec.heights.close}`);
        return false;
      }
      default:
        return false;
    }
  }

  function drive(id) {
    if (running.has(id)) return;
    const loop = (async () => {
      for (;;) {
        try {
          const again = await step(id);
          const rec = store.get(id);
          if (rec.error) { rec.error = null; store.save(rec); }
          if (!again) break;
        } catch (e) {
          log(`[${id}] ${e?.code ?? ''} ${e?.message ?? e}`);
          const rec = store.get(id); rec.error = String(e?.message ?? e).slice(0, 300); store.save(rec);
          await sleep(30_000);
        }
      }
    })().finally(() => running.delete(id));
    running.set(id, loop);
  }

  function resumeAll() {
    for (const rec of store.list()) if (!['registering', 'closed'].includes(rec.state)) drive(rec.poll.pollId);
  }

  return { create, issuePass, enroll, open, resumeAll };
}

/** What anyone may see. Passes are public (which apartments took part); the box key only after the close. */
export function publicPoll(rec, tip) {
  const out = {
    poll: rec.poll, state: rec.state, createdAt: rec.createdAt, pub: rec.pub, box: rec.box,
    passes: rec.passes, passCount: rec.passes.length, tokenCount: rec.tokens.length,
    tx: rec.tx, heights: rec.heights, error: rec.error, tip,
  };
  if (rec.register) out.register = rec.register;
  if (rec.state === 'closed') { out.tally = rec.tally; out.boxKey = rec.boxKey; }
  return out;
}

export function httpError(status, message) { const e = new Error(message); e.status = status; return e; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { bitmapUnits, hex };
