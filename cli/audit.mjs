#!/usr/bin/env node
// Recount a Dauys poll from the chain alone. No server, no trust in the chair.
//
//   node cli/audit.mjs --poll <id> --ledger-key <uview…> --box-key <uview…> --from <height> [--secret <b64url k>]…
//
// Exit code 0 = every check passed.
import { readWithViewingKey } from '../lib/chain.mjs';
import { b64u } from '../lib/protocol.mjs';
import { auditPoll } from '../lib/verify.mjs';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const all = (name) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));
const pollId = opt('poll'); const ledgerKey = opt('ledger-key'); const boxKey = opt('box-key'); const from = Number(opt('from'));
if (!pollId || !ledgerKey || !boxKey || !Number.isInteger(from)) {
  console.error('usage: node cli/audit.mjs --poll <id> --ledger-key <uview…> --box-key <uview…> --from <height> [--secret <k>]…');
  process.exit(2);
}

const t0 = Date.now();
console.log(`Scanning Zcash testnet from block ${from} with two view-only wallets…`);
const [ledger, box] = await Promise.all([readWithViewingKey(ledgerKey, from), readWithViewingKey(boxKey, from)]);
const records = ledger.filter((r) => r.memo.pollId === pollId);
for (const r of records) console.log(`  ledger  #${r.height}  ${r.txid.slice(0, 16)}…  ${r.text.slice(0, 90)}${r.text.length > 90 ? '…' : ''}`);
console.log(`  ballot box: ${box.filter((b) => b.memo.kind === 'ballot').length} ballot memo(s)`);

const a = auditPoll({ pollId, ledger, box, boxKey, mySecrets: all('secret').map((s) => b64u.dec(s)) });
console.log('');
for (const c of a.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.id.padEnd(16)} ${c.detail}`);
if (a.result) {
  const r = a.result;
  console.log('');
  console.log(`  ${r.poll.question}`);
  r.poll.options.forEach((o, i) => console.log(`    ${o.padEnd(16)} ${String(r.counts[i]).padStart(3)}${r.winner === i ? '  ← decision' : ''}`));
  console.log(`  valid ${r.valid}/${r.poll.units}, turnout ${r.turnoutPct.toFixed(0)}%, quorum ${r.poll.quorum}% ${r.quorumMet ? 'met' : 'NOT met'}, rejected ${r.rejected.length}`);
  for (const x of r.rejected) console.log(`    rejected ${x.txid.slice(0, 16)}… : ${x.why}`);
}
console.log('');
console.log(a.ok ? `HONEST: the published result matches the chain (${((Date.now() - t0) / 1000).toFixed(1)} s)` : 'MISMATCH: do not trust this result');
process.exit(a.ok ? 0 : 1);
