import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ballotProof, bitmapUnits, buildRegister, countBallots, hex, keyHash, memo, normalizePoll,
  parseMemo, randomSecret, tokenOf, verifyMerkle,
} from '../lib/protocol.mjs';
import { auditPoll } from '../lib/verify.mjs';

const base = { pollId: 'roof2026', building: 'Абая 10', question: 'Ремонт крыши за 4.2 млн ₸?', options: ['За', 'Против', 'Воздерживаюсь'], units: 12, quorum: 50, window: 200 }; // REG at 800 -> voting until 1000

function setup(n = 8, units = 12) {
  const poll = normalizePoll({ ...base, units });
  const owners = Array.from({ length: n }, (_, i) => ({ unit: i + 1, k: randomSecret() }));
  const reg = buildRegister(units, owners.map((o) => o.unit), owners.map((o) => tokenOf(poll.pollId, o.k)));
  const register = parseMemo(memo.register(poll.pollId, reg.count, reg.root, reg.bitmap));
  const ballot = (o, choice, height, txid = `tx${o.unit}-${height}`) => {
    const { index, proof } = ballotProof(reg.leaves, tokenOf(poll.pollId, o.k));
    return { memo: parseMemo(memo.ballot(poll.pollId, o.k, choice, index, proof)), height, txid };
  };
  return { poll, owners, reg, register, ballot };
}

test('poll validation', () => {
  assert.throws(() => normalizePoll({ ...base, options: ['only one'] }));
  assert.throws(() => normalizePoll({ ...base, units: 1 }));
  assert.throws(() => normalizePoll({ ...base, question: 'a|b' }));
  assert.throws(() => normalizePoll({ ...base, pollId: 'BAD ID' }));
  const p = normalizePoll(base);
  assert.deepEqual(parseMemo(memo.poll(p)).poll, p);
});

test('token hides the secret and binds to the poll', () => {
  const k = randomSecret();
  assert.notEqual(hex(tokenOf('pollaaaa', k)), hex(tokenOf('pollbbbb', k)));
  assert.equal(hex(tokenOf('pollaaaa', k)), hex(tokenOf('pollaaaa', k)));
  assert.throws(() => tokenOf('pollaaaa', new Uint8Array(31)));
});

test('register: sorted leaves, bitmap, no double registration', () => {
  const { reg, poll, owners } = setup(5);
  assert.deepEqual(bitmapUnits(reg.bitmap, poll.units), [1, 2, 3, 4, 5]);
  for (const o of owners) {
    const t = tokenOf(poll.pollId, o.k);
    const { index, proof } = ballotProof(reg.leaves, t);
    assert.ok(verifyMerkle(t, index, proof, reg.root));
  }
  const t = () => tokenOf('pollaaaa', randomSecret());
  assert.throws(() => buildRegister(4, [1, 1], [t(), t()]), /twice/);
  assert.throws(() => buildRegister(4, [5], [t()]), /not in/);
  assert.throws(() => buildRegister(4, [1], [t(), t()]), /only 1 passes/);
  const same = t();
  assert.throws(() => buildRegister(4, [1, 2], [same, same]), /duplicate/);
});

test('every memo fits in 512 bytes at the limits', () => {
  const p = normalizePoll({ ...base, units: 400, question: 'x'.repeat(200), options: ['y'.repeat(40), 'z'.repeat(40), 'w'.repeat(40), 'v'.repeat(40)] });
  assert.ok(new TextEncoder().encode(memo.poll(p)).length <= 512);
  const { reg } = setup(400, 400);
  assert.ok(memo.register('roof2026', reg.count, reg.root, reg.bitmap).length <= 512);
  const k = randomSecret();
  const proof = Array.from({ length: 9 }, () => randomSecret()); // 400 leaves -> 512-wide tree -> 9 levels
  assert.ok(memo.ballot('roof2026', k, 3, 399, proof).length <= 512);
});

test('count: one vote per apartment, first ballot wins', () => {
  const { poll, owners, register, ballot } = setup(8);
  const ballots = [
    ballot(owners[0], 0, 900), ballot(owners[1], 0, 901), ballot(owners[2], 1, 902),
    ballot(owners[3], 0, 903), ballot(owners[4], 2, 904), ballot(owners[5], 0, 905),
    ballot(owners[0], 1, 950), // second ballot from the same apartment: rejected
  ];
  const t = countBallots({ poll, register, registerHeight: 800, ballots });
  assert.deepEqual(t.counts, [4, 1, 1]);
  assert.equal(t.valid, 6);
  assert.equal(t.rejected.length, 1);
  assert.match(t.rejected[0].why, /already voted/);
  assert.equal(t.quorumMet, true); // 6 of 12 = 50%
  assert.equal(t.winner, 0);       // 4 of 6 > half
});

test('count: rejects forged, late, early and out-of-range ballots', () => {
  const { poll, owners, register, ballot } = setup(4);
  const stranger = { unit: 99, k: randomSecret() };
  const forged = { memo: parseMemo(memo.ballot(poll.pollId, stranger.k, 0, 0, [])), height: 900, txid: 'forged' };
  const bad = ballot(owners[1], 0, 900); bad.memo.choice = 7;
  const t = countBallots({ poll, register, registerHeight: 800, ballots: [
    forged, bad, ballot(owners[2], 0, 1001), ballot(owners[3], 0, 800), ballot(owners[0], 1, 999), { ...ballot(owners[0], 0, null), height: null },
  ] });
  assert.deepEqual(t.counts, [0, 1, 0]);
  const why = t.rejected.map((r) => r.why).join(' / ');
  for (const w of ['not in the register', 'no such option', 'after the deadline', 'before voting opened', 'not mined']) assert.match(why, new RegExp(w));
  assert.equal(t.quorumMet, false);
  assert.equal(t.winner, null);
});

test('no winner on a tie or without a majority', () => {
  const { poll, owners, register, ballot } = setup(8);
  const tie = countBallots({ poll, register, registerHeight: 800, ballots: [0, 0, 0, 1, 1, 1].map((c, i) => ballot(owners[i], c, 900 + i)) });
  assert.equal(tie.winner, null);
  const plural = countBallots({ poll, register, registerHeight: 800, ballots: [0, 0, 0, 1, 1, 2, 2].map((c, i) => ballot(owners[i], c, 900 + i)) });
  assert.equal(plural.winner, null); // 3 of 7 is not a majority
});

function ledgerFor(s, tallyCounts, boxKey = 'uviewtest1boxkey') {
  const t = countBallots({ poll: s.poll, register: s.register, registerHeight: 800, ballots: s.ballots });
  const counts = tallyCounts ?? t.counts;
  return [
    { memo: parseMemo(memo.poll(s.poll)), height: 790, txid: 'P' },
    { memo: s.register, height: 800, txid: 'R' },
    { memo: parseMemo(memo.close(s.poll.pollId, counts, t.valid, t.rejected.length, keyHash(boxKey))), height: 1010, txid: 'X' },
  ];
}

test('audit: honest poll passes, owner finds their receipt', () => {
  const s = setup(8);
  s.ballots = [0, 1, 0, 0, 2].map((c, i) => s.ballot(s.owners[i], c, 900 + i));
  const a = auditPoll({ pollId: s.poll.pollId, ledger: ledgerFor(s), box: s.ballots, boxKey: 'uviewtest1boxkey', mySecrets: [s.owners[1].k, s.owners[7].k] });
  assert.ok(a.ok, JSON.stringify(a.checks.filter((c) => !c.ok)));
  assert.equal(a.result.receipts[0].status, 'counted');
  assert.equal(a.result.receipts[0].choice, 'Против');
  assert.equal(a.result.receipts[1].status, 'not used');
});

test('audit: catches a falsified tally, a swapped box key and a hidden ballot', () => {
  const s = setup(8);
  s.ballots = [0, 1, 1, 1, 2].map((c, i) => s.ballot(s.owners[i], c, 900 + i));
  const lie = auditPoll({ pollId: s.poll.pollId, ledger: ledgerFor(s, [3, 1, 1]), box: s.ballots, boxKey: 'uviewtest1boxkey' });
  assert.equal(lie.ok, false);
  assert.equal(lie.checks.find((c) => c.id === 'tally').ok, false);

  const swapped = auditPoll({ pollId: s.poll.pollId, ledger: ledgerFor(s), box: s.ballots, boxKey: 'uviewtest1OTHER' });
  assert.equal(swapped.checks.find((c) => c.id === 'box-key').ok, false);

  const hidden = auditPoll({ pollId: s.poll.pollId, ledger: ledgerFor(s), box: s.ballots.slice(1), boxKey: 'uviewtest1boxkey' });
  assert.equal(hidden.checks.find((c) => c.id === 'tally').ok, false);
});

test('audit: a second REGISTER (ghost voters added later) fails', () => {
  const s = setup(4);
  s.ballots = [s.ballot(s.owners[0], 0, 900)];
  const ledger = ledgerFor(s);
  ledger.push({ memo: s.register, height: 850, txid: 'R2' });
  const a = auditPoll({ pollId: s.poll.pollId, ledger, box: s.ballots, boxKey: 'uviewtest1boxkey' });
  assert.equal(a.checks.find((c) => c.id === 'single-register').ok, false);
});
