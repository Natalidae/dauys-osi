import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blind, decodeInt, decodePriv, decodePub, encodeInt, encodePriv, encodePub, generateKey, signBlinded, unblind, verifyPass } from '../lib/blind.mjs';
import { randomSecret, tokenOf } from '../lib/protocol.mjs';

const key = await generateKey();
const pub = decodePub(encodePub(key));

test('blind pass round trip through the wire format', () => {
  const priv = decodePriv(encodePriv(key));
  const token = tokenOf('roof2026', randomSecret());
  const { blinded, r } = blind(pub, 'roof2026', token);
  const wire = encodeInt(blinded, pub);
  const bs = signBlinded(priv, decodeInt(wire));
  const s = unblind(pub, 'roof2026', token, decodeInt(encodeInt(bs, pub)), r);
  assert.ok(verifyPass(pub, 'roof2026', token, s));
});

test('the chair sees an unlinkable blinded value', () => {
  const token = tokenOf('roof2026', randomSecret());
  const a = blind(pub, 'roof2026', token).blinded;
  const b = blind(pub, 'roof2026', token).blinded;
  assert.notEqual(a, b); // same token, different blinding each time
});

test('a pass does not work for another token or another poll', () => {
  const token = tokenOf('roof2026', randomSecret());
  const { blinded, r } = blind(pub, 'roof2026', token);
  const s = unblind(pub, 'roof2026', token, signBlinded(key, blinded), r);
  assert.equal(verifyPass(pub, 'roof2026', tokenOf('roof2026', randomSecret()), s), false);
  assert.equal(verifyPass(pub, 'lift2026', token, s), false);
  assert.equal(verifyPass(pub, 'roof2026', token, s + 1n), false);
});

test('unblind refuses a bad signature from the chair', () => {
  const token = tokenOf('roof2026', randomSecret());
  const { r } = blind(pub, 'roof2026', token);
  assert.throws(() => unblind(pub, 'roof2026', token, 12345n, r), /invalid/);
});
