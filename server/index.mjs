// Dauys server: the chair's console, the demo owner phones and the audit page.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPLORER_TX, openChair, readWithViewingKey, tipHeight } from '../lib/chain.mjs';
import { PollStore, createEngine, httpError, publicPoll } from '../lib/poll.mjs';
import { parseMemo } from '../lib/protocol.mjs';
import { auditPoll } from '../lib/verify.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.DAUYS_DATA ?? join(ROOT, 'data');
const PORT = Number(process.env.PORT ?? 8788);

const chain = await openChair(join(DATA, 'chair'));
const store = new PollStore(DATA);
const engine = createEngine({ chain, store });
let tip = await tipHeight();
engine.resumeAll();
setInterval(async () => { try { await chain.sync(); tip = await tipHeight(); } catch (e) { console.log('sync', e?.message); } }, 20_000);

const STATIC = {
  '/': 'public/index.html',
  '/style.css': 'public/style.css',
  '/app.js': 'public/app.js',
  '/lib/protocol.mjs': 'lib/protocol.mjs',
  '/lib/blind.mjs': 'lib/blind.mjs',
  '/lib/verify.mjs': 'lib/verify.mjs',
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const NOBLE = join(ROOT, 'node_modules/@noble/hashes');

function send(res, status, body, type = 'application/json') {
  const text = type === 'application/json' ? JSON.stringify(body, (_, v) => (typeof v === 'bigint' ? v.toString() : v)) : body;
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(text);
}
async function body(req) {
  let s = '';
  for await (const c of req) { s += c; if (s.length > 64_000) throw httpError(413, 'too large'); }
  try { return s ? JSON.parse(s) : {}; } catch { throw httpError(400, 'bad JSON'); }
}
const ownerName = (n) => {
  const i = Number(n);
  if (!Number.isInteger(i) || i < 1 || i > chain.ownerCount) throw httpError(404, 'no such demo phone');
  return `owner-${i}`;
};

async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = (re) => p.match(re);
  let g;

  if (req.method === 'GET' && STATIC[p]) {
    return send(res, 200, readFileSync(join(ROOT, STATIC[p])), TYPES[extname(STATIC[p])]);
  }
  if (req.method === 'GET' && (g = m(/^\/vendor\/noble\/([\w./-]+\.js)$/))) {
    const f = normalize(join(NOBLE, g[1]));
    if (!f.startsWith(NOBLE) || !existsSync(f) || !statSync(f).isFile()) throw httpError(404, 'not found');
    return send(res, 200, readFileSync(f), 'text/javascript');
  }

  if (req.method === 'GET' && p === '/api/status') {
    return send(res, 200, {
      tip, network: 'testnet', explorer: EXPLORER_TX,
      chair: { address: await chain.address('chair'), balance: await chain.balance('chair') },
      ledger: { address: await chain.address('ledger'), viewingKey: await chain.ledgerViewingKey() },
      owners: chain.ownerCount,
    });
  }
  if (req.method === 'GET' && p === '/api/polls') {
    return send(res, 200, store.list().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => publicPoll(r, tip)));
  }
  if (req.method === 'POST' && p === '/api/polls') {
    const b = await body(req);
    try { return send(res, 201, publicPoll(await engine.create(b), tip)); } catch (e) { throw e.status ? e : httpError(400, e.message); }
  }
  if ((g = m(/^\/api\/polls\/([a-z0-9]+)$/)) && req.method === 'GET') {
    const r = store.get(g[1]);
    if (!r) throw httpError(404, 'no such poll');
    return send(res, 200, publicPoll(r, tip));
  }
  if ((g = m(/^\/api\/polls\/([a-z0-9]+)\/pass$/)) && req.method === 'POST') {
    const b = await body(req);
    return send(res, 200, await engine.issuePass(g[1], Number(b.unit), String(b.blinded ?? '')));
  }
  if ((g = m(/^\/api\/polls\/([a-z0-9]+)\/enroll$/)) && req.method === 'POST') {
    const b = await body(req);
    try { return send(res, 200, await engine.enroll(g[1], String(b.token ?? ''), String(b.sig ?? ''))); } catch (e) { throw e.status ? e : httpError(400, e.message); }
  }
  if ((g = m(/^\/api\/polls\/([a-z0-9]+)\/open$/)) && req.method === 'POST') {
    try { return send(res, 200, publicPoll(await engine.open(g[1]), tip)); } catch (e) { throw e.status ? e : httpError(400, e.message); }
  }

  // Demo phones. A real owner pastes the zcash: link into their own wallet instead.
  if ((g = m(/^\/api\/owners\/(\d+)$/)) && req.method === 'GET') {
    const name = ownerName(g[1]);
    return send(res, 200, { address: await chain.address(name), balance: await chain.balance(name) });
  }
  if ((g = m(/^\/api\/owners\/(\d+)\/send$/)) && req.method === 'POST') {
    const name = ownerName(g[1]);
    const b = await body(req);
    const rec = store.get(String(b.pollId ?? ''));
    if (!rec) throw httpError(404, 'no such poll');
    if (rec.state !== 'voting') throw httpError(409, 'voting is not open');
    let parsed;
    try { parsed = parseMemo(String(b.memo)); } catch { parsed = null; }
    if (parsed?.kind !== 'ballot' || parsed.pollId !== rec.poll.pollId) throw httpError(400, 'not a ballot for this poll');
    // The demo phone does not keep the memo; it only signs and broadcasts.
    const txid = await chain.send(name, [{ to: rec.box.address, memo: String(b.memo) }]);
    return send(res, 200, { txid });
  }

  // Independent audit: two throwaway wallets that hold only the published viewing keys.
  if (req.method === 'POST' && p === '/api/audit') {
    const b = await body(req);
    const from = Number(b.from);
    if (!Number.isInteger(from) || from < 1) throw httpError(400, 'from must be a block height');
    const t0 = Date.now();
    let ledger; let box;
    try {
      [ledger, box] = await Promise.all([readWithViewingKey(String(b.ledgerKey).trim(), from), readWithViewingKey(String(b.boxKey).trim(), from)]);
    } catch (e) { throw httpError(400, `could not scan with these keys: ${e.message}`); }
    const a = auditPoll({ pollId: String(b.pollId), ledger, box, boxKey: String(b.boxKey) });
    return send(res, 200, { ...a, scannedMs: Date.now() - t0, records: ledger.filter((r) => r.memo.pollId === b.pollId).map(({ txid, height, text }) => ({ txid, height, text })) });
  }
  throw httpError(404, 'not found');
}

createServer((req, res) => {
  route(req, res).catch((e) => {
    if (!e.status) console.log(req.method, req.url, e?.code ?? '', e?.message ?? e);
    send(res, e.status ?? 500, { error: e.status ? e.message : `${e?.code ?? 'error'}: ${e?.message ?? e}` });
  });
}).listen(PORT, () => console.log(`Dauys on http://localhost:${PORT}  (tip ${tip})`));
