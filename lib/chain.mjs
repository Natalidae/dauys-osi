// Zcash testnet layer, on @zcashlabs/zcash.js. Adapted from my own earlier hackathon
// project fair-mafia-zcash (same wallet plumbing; see README "What was reused").
//
// One wallet database, one mnemonic:
//   index 0     "chair"    pays fees, sends POLL / REGISTER / CLOSE records
//   index 1     "ledger"   public bulletin board. Its viewing key is published, so
//                          anyone can read the records. It never spends.
//   index 2..7  "owner-N"  demo phones for apartments 1..6, so the flow can be shown
//                          on one machine. A real owner votes from their own wallet.
// Ballot box: a NEW key per poll, made in a throwaway wallet. Only its address and
// viewing key are kept; the spending key is dropped at once. The server does not load
// the viewing key until the voting window is over, then publishes it.

import {
  accountIndex, createLightClient, createWalletClient, resolveBirthday, viewing, formatZec,
} from '@zcashlabs/zcash.js';
import { generateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseMemo } from './protocol.mjs';

export const ENDPOINT = process.env.ZCASH_LIGHTWALLETD ?? 'https://testnet.zec.rocks:443';
export const NETWORK = 'testnet';
export const EXPLORER_TX = 'https://testnet.zecblock.com/tx/';
export const ADDRESS_REQUEST = Object.freeze({ format: 'unified', transparent: 'omit', sapling: 'omit', ironwood: 'require' });
/** Each record output carries 0.00001 TAZ (the SDK refuses zero-value payments). */
export const RECORD_AMOUNT = 1000n;
/** Fee money for a demo owner wallet: enough for a few ballots. */
export const OWNER_TOPUP = 60_000n;
export const CONFIRMATIONS = Number(process.env.CONFIRMATIONS ?? 1);
export const DEMO_OWNERS = 6;

let lightPromise;
export function light() {
  lightPromise ??= createLightClient(ENDPOINT, { network: NETWORK });
  return lightPromise;
}
export async function tipHeight() { return (await (await light()).getTip()).height; }

async function openWithRetry(open, tries = 15) {
  for (let i = 1; ; i++) {
    try { return await open(); } catch (e) {
      if (e?.code !== 'STORAGE_BUSY' || i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

async function exportUfvk(signer, network, index) {
  const descriptor = await signer.getAccount({ network, selector: { kind: 'derived', accountIndex: accountIndex(index) } });
  return viewing.export({ account: descriptor, format: 'ufvk', acknowledge: 'discloses-viewing-authority' });
}

/** Opens (first run: creates) the chair's wallet in `dir`. */
export async function openChair(dir, { owners = DEMO_OWNERS } = {}) {
  mkdirSync(dir, { recursive: true });
  const phrasePath = join(dir, 'chair.mnemonic');
  if (!existsSync(phrasePath)) writeFileSync(phrasePath, generateMnemonic(wordlist, 256), { mode: 0o600 });
  const phrase = readFileSync(phrasePath, 'utf8').trim();
  const mnemonic = () => new TextEncoder().encode(phrase);

  const wallet = await openWithRetry(() => createWalletClient(ENDPOINT, {
    network: NETWORK,
    storage: { kind: 'node-filesystem', path: join(dir, 'wallet') },
    // Testnet demo speed: spend after 1 confirmation. Raise for real use.
    confirmations: { trusted: CONFIRMATIONS, untrusted: CONFIRMATIONS, allowZeroConfirmationShielding: false },
  }));

  const names = ['chair', 'ledger', ...Array.from({ length: owners }, (_, i) => `owner-${i + 1}`)];
  let existing = await wallet.accounts.list();
  let birthday;
  for (let i = existing.length; i < names.length; i++) {
    birthday ??= await resolveBirthday({ light: await light(), firstScanHeight: (await tipHeight()) - 5 });
    const m = mnemonic();
    try {
      const r = await wallet.accounts.import({ mnemonic: m, accountIndex: accountIndex(i), birthday, name: names[i] });
      await r.signer.dispose();
    } finally { m.fill(0); }
  }
  existing = await wallet.accounts.list();
  const byName = Object.fromEntries(existing.map((a) => [a.name, a]));

  // Signers: the chair, and the demo owner phones. Never the ledger.
  const signers = [];
  for (const name of names.filter((n) => n !== 'ledger')) {
    const m = mnemonic();
    let signer;
    try { signer = await wallet.accounts.restoreSigner({ accountId: byName[name].id, mnemonic: m }); } finally { m.fill(0); }
    const binding = await wallet.accounts.attachSigner({ accountId: byName[name].id, signer });
    if (binding.state !== 'ready') throw new Error(`${name} signer is not ready`);
    signers.push({ signer, binding });
  }

  const addressCache = new Map();
  let ledgerUfvk = null;
  let queue = Promise.resolve();
  const locked = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

  async function balanceOf(name) {
    const b = await wallet.getBalance({ accountId: byName[name].id });
    if (!b.amounts) return null;
    const iw = b.amounts.ironwood;
    return { total: b.amounts.total, spendable: iw.spendable, pending: iw.pendingSpendability + iw.changePendingConfirmation };
  }

  async function sendNow(from, outputs, idempotencyKey) {
    const payments = outputs.map((o) => ({ to: o.to, amount: o.amount ?? RECORD_AMOUNT, ...(o.memo ? { memo: { text: o.memo } } : {}) }));
    let pending;
    for (let attempt = 1; ; attempt++) {
      await wallet.sync();
      try {
        pending = await wallet.send({
          accountId: byName[from].id,
          ...(payments.length === 1 ? payments[0] : { payments }),
          ...(idempotencyKey ? { idempotencyKey } : {}),
        });
        break;
      } catch (e) {
        if (e?.code === 'SYNC_REQUIRED' && attempt < 5) continue;
        if (e?.code === 'INSUFFICIENT_FUNDS' && attempt < 40) {
          const b = await balanceOf(from);
          if (b && b.pending > 0n) { await new Promise((r) => setTimeout(r, 10_000)); continue; }
        }
        throw e;
      }
    }
    const snap = await pending.snapshot();
    return String(snap.steps.map((st) => st.txid).filter(Boolean).at(-1));
  }

  return {
    wallet,
    accounts: byName,
    ownerCount: owners,

    async address(name) {
      if (!addressCache.has(name)) {
        const a = await locked(() => wallet.addresses.next({ accountId: byName[name].id, request: ADDRESS_REQUEST }));
        addressCache.set(name, a.address);
      }
      return addressCache.get(name);
    },

    async ledgerViewingKey() {
      if (ledgerUfvk) return ledgerUfvk;
      const m = mnemonic();
      let s;
      try {
        await queue;
        s = await wallet.accounts.restoreSigner({ accountId: byName.ledger.id, mnemonic: m });
        ledgerUfvk = await exportUfvk(s, wallet.network, 1);
        return ledgerUfvk;
      } finally { m.fill(0); await s?.dispose(); }
    },

    sync() {
      return locked(async () => {
        const s = await wallet.sync();
        return { height: s.scan?.fullyScannedHeight ?? null, done: s.targetReached };
      });
    },

    async balance(name = 'chair') {
      const b = await locked(() => balanceOf(name));
      return b && { total: formatZec(b.total), spendable: formatZec(b.spendable), pending: formatZec(b.pending), zat: b.total };
    },

    /** One transaction from `from`, many outputs. Returns the txid once broadcast. */
    send(from, outputs, idempotencyKey) {
      return locked(() => sendNow(from, outputs, idempotencyKey));
    },

    async waitMined(txid, { timeoutMs = 25 * 60_000, everyMs = 10_000 } = {}) {
      const start = Date.now();
      for (;;) {
        const h = await locked(async () => {
          await wallet.sync();
          const tx = await wallet.getTransaction({ txid });
          return tx?.accounts?.find((a) => a.minedHeight != null)?.minedHeight ?? null;
        });
        if (h != null) return h;
        if (Date.now() - start > timeoutMs) throw new Error(`transaction ${txid} not mined after ${timeoutMs / 1000}s`);
        await new Promise((r) => setTimeout(r, everyMs));
      }
    },

    memosFor(name) { return locked(() => readMemos(wallet, byName[name].id)); },

    async close() {
      await queue;
      for (const { binding, signer } of signers) { await binding.dispose(); await signer.dispose(); }
      await wallet.close();
    },
  };
}

/**
 * A fresh ballot box. Built in a throwaway in-memory wallet; the mnemonic exists only
 * inside this function. Returns { address, ufvk, birthdayHeight }.
 */
export async function createBallotBox() {
  const phrase = generateMnemonic(wordlist, 256);
  const wallet = await createWalletClient(ENDPOINT, { network: NETWORK, storage: { kind: 'memory' } });
  const m = new TextEncoder().encode(phrase);
  try {
    const birthdayHeight = (await tipHeight()) - 2;
    const birthday = await resolveBirthday({ light: await light(), firstScanHeight: birthdayHeight });
    const r = await wallet.accounts.import({ mnemonic: m, accountIndex: accountIndex(0), birthday, name: 'box' });
    try {
      const { address } = await wallet.addresses.next({ accountId: r.account?.id ?? (await wallet.accounts.list())[0].id, request: ADDRESS_REQUEST });
      const ufvk = await exportUfvk(r.signer, wallet.network, 0);
      return { address, ufvk, birthdayHeight };
    } finally { await r.signer.dispose(); }
  } finally { m.fill(0); await wallet.close(); }
}

/** Read every DAU1 memo an account received. Works for view-only accounts. */
export async function readMemos(wallet, accountId) {
  const out = [];
  let cursor;
  do {
    const page = await wallet.getHistory({ accountId, ...(cursor ? { cursor } : {}), limit: 100 });
    for (const entry of page.items) {
      const tx = await wallet.getTransaction({ txid: entry.txid });
      for (const o of tx?.outputs ?? []) {
        if (!o.receivingAccountIds?.includes(accountId) || o.memo?.kind !== 'text') continue;
        let parsed = null;
        try { parsed = parseMemo(o.memo.text); } catch { parsed = null; }
        if (parsed) out.push({ txid: String(entry.txid), height: entry.minedHeight ?? null, memo: parsed, text: o.memo.text });
      }
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out;
}

/** Independent reader: a throwaway wallet that holds only a published viewing key. */
export async function readWithViewingKey(ufvk, fromHeight) {
  const wallet = await createWalletClient(ENDPOINT, { network: NETWORK, storage: { kind: 'memory' } });
  try {
    const birthday = await resolveBirthday({ light: await light(), firstScanHeight: fromHeight });
    const account = await wallet.accounts.import({ viewingKey: ufvk, birthday, viewOnly: true, name: 'view only' });
    const s = await wallet.sync();
    if (!s.targetReached) throw new Error('view-only scan stopped early');
    return await readMemos(wallet, account.id);
  } finally {
    await wallet.close();
  }
}
