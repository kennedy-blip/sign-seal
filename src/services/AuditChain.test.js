import test from 'node:test';
import assert from 'node:assert/strict';
import { ZERO_HASH, hashAuditEvent, merkleRoot, verifyAuditChain } from './AuditChain.js';

function event(sequence, previousHash, action = 'DOCUMENT_IMPORTED') {
  return {
    sequence, envelopeId: 'env-1', eventId: `evt-${sequence}`,
    timestampUtc: '2026-12-15T12:00:00.000Z', timestampSource: 'DEVICE_CLOCK',
    actorId: 'actor-1', actorDisplayName: 'Example Signer', actorRole: 'Signer',
    action, documentSha256: 'a'.repeat(64), payloadSha256: 'b'.repeat(64),
    previousHash, consentVersion: '', signerPublicKeyHex: ''
  };
}

test('audit event hash is deterministic and domain-separated', () => {
  const first = event(1, ZERO_HASH);
  assert.equal(hashAuditEvent(first), hashAuditEvent({ ...first }));
  assert.notEqual(hashAuditEvent(first), hashAuditEvent({ ...first, action: 'DOCUMENT_VIEWED' }));
});

test('validates a complete append-only event chain and Merkle root', () => {
  const first = event(1, ZERO_HASH);
  first.hash = hashAuditEvent(first);
  const second = event(2, first.hash, 'SIGNER_CONSENT_RECORDED');
  second.hash = hashAuditEvent(second);
  const root = merkleRoot([first.hash, second.hash]);
  assert.deepEqual(verifyAuditChain([first, second], second.hash, root), {
    valid: true, head: second.hash, merkleRoot: root, eventCount: 2
  });
});

test('rejects a modified event and a broken predecessor', () => {
  const first = event(1, ZERO_HASH);
  first.hash = hashAuditEvent(first);
  const second = event(2, first.hash);
  second.hash = hashAuditEvent(second);
  const changed = { ...second, actorDisplayName: 'Changed after signing' };
  assert.equal(verifyAuditChain([first, changed]).valid, false);
  assert.equal(verifyAuditChain([first, { ...second, previousHash: ZERO_HASH }]).valid, false);
});

test('rejects unsafe sequence values', () => {
  assert.throws(() => hashAuditEvent(event(Number.MAX_SAFE_INTEGER + 1, ZERO_HASH)), RangeError);
});
