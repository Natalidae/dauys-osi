// Audit a closed poll from public data only: the ledger records and the ballot box
// read with the viewing key published at the close.

import { bitmapUnits, countBallots, hex, keyHash, tokenOf } from './protocol.mjs';

/**
 * @param {object} a
 * @param {string} a.pollId
 * @param {Array<{memo, height, txid}>} a.ledger   DAU1 records read with the ledger viewing key
 * @param {Array<{memo, height, txid}>} a.box      DAU1 ballots read with the box viewing key
 * @param {string} a.boxKey                        the published box viewing key
 * @param {Uint8Array[]} [a.mySecrets]             owners' own secrets, to check their ballots
 */
export function auditPoll({ pollId, ledger, box, boxKey, mySecrets = [] }) {
  const checks = [];
  const check = (id, ok, detail) => { checks.push({ id, ok: Boolean(ok), detail }); return Boolean(ok); };
  const mine = ledger.filter((r) => r.memo?.pollId === pollId);
  const of = (k) => mine.filter((r) => r.memo.kind === k);
  const [polls, regs, closes] = [of('poll'), of('register'), of('close')];

  check('single-poll', polls.length === 1, `${polls.length} POLL record(s)`);
  check('single-register', regs.length === 1, `${regs.length} REGISTER record(s)`);
  check('single-close', closes.length === 1, `${closes.length} CLOSE record(s)`);
  if (polls.length !== 1 || regs.length !== 1 || closes.length !== 1) return done();
  const [P, R, X] = [polls[0], regs[0], closes[0]];
  const poll = P.memo.poll;
  if (!check('mined', [P, R, X].every((r) => Number.isInteger(r.height)), `POLL ${P.height}, REGISTER ${R.height}, CLOSE ${X.height}`)) return done();

  const deadline = R.height + poll.window;
  check('order', P.height <= R.height && X.height > deadline,
    `POLL ${P.height} ≤ REGISTER ${R.height}, voting until ${deadline} < CLOSE ${X.height}`);
  const registered = bitmapUnits(R.memo.bitmap, poll.units);
  check('register-size', R.memo.count <= registered.length && registered.length <= poll.units,
    `${R.memo.count} tokens, ${registered.length} apartments got a pass, ${poll.units} in the building`);
  check('box-key', hex(keyHash(boxKey)) === X.memo.keyHash, 'the published ballot-box key is the one committed in CLOSE');

  const ballots = box.filter((b) => b.memo?.kind === 'ballot' && b.memo.pollId === pollId);
  const t = countBallots({ poll, register: R.memo, registerHeight: R.height, ballots });
  check('ballots-valid', t.valid <= R.memo.count, `${t.valid} valid ballots, ${t.rejected.length} rejected, ${R.memo.count} registered`);
  check('tally', equalCounts(t.counts, X.memo.counts) && t.valid === X.memo.valid && t.rejected.length === X.memo.rejected,
    `recount ${poll.options.map((o, i) => `${o}: ${t.counts[i]}`).join(', ')} ${equalCounts(t.counts, X.memo.counts) ? '=' : '≠'} published ${X.memo.counts.join(', ')}`);

  const receipts = mySecrets.map((k) => {
    const token = tokenOf(pollId, k);
    const id = hex(token).slice(0, 16);
    const hit = t.accepted.find((a) => a.nullifier === id);
    const r = hit
      ? { token: id, status: 'counted', choice: poll.options[hit.choice], txid: hit.txid }
      : { token: id, status: 'not used' };
    check(`receipt-${id.slice(0, 8)}`, true, hit ? `your ballot was counted as "${r.choice}"` : 'no ballot used your token: nobody voted in your name');
    return r;
  });

  return done({
    poll, registered, counts: t.counts, valid: t.valid, rejected: t.rejected, accepted: t.accepted,
    turnoutPct: t.turnoutPct, quorumMet: t.quorumMet, winner: t.winner, receipts,
    heights: { poll: P.height, register: R.height, deadline, close: X.height },
  });

  function done(result) {
    return { ok: checks.length > 0 && checks.every((c) => c.ok), checks, result };
  }
}

function equalCounts(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }
