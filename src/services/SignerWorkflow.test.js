import test from 'node:test';
import assert from 'node:assert/strict';
import { buildConsentEvent } from './SignerWorkflow.js';
import { verifyAuditChain, ZERO_HASH } from './AuditChain.js';

test('builds a self-attested consent event that verifies in the local audit chain', () => {
  const event = buildConsentEvent({
    envelopeId: 'env-1', signerId: 'signer-1', displayName: 'Alex Example',
    documentBytes: new Uint8Array([1, 2, 3]), consentText: 'I reviewed and acknowledge.',
    timestampUtc: '2026-12-15T12:00:00.000Z'
  });
  assert.equal(event.previousHash, ZERO_HASH);
  assert.equal(event.timestampSource, 'DEVICE_CLOCK');
  assert.equal(event.identityAssurance, 'SELF_ATTESTED');
  assert.equal(verifyAuditChain([event]).valid, true);
});

test('consent content is bound into the event payload hash', () => {
  const input = {
    envelopeId: 'env-1', signerId: 'signer-1', displayName: 'Alex Example',
    documentBytes: new Uint8Array([1, 2, 3]), timestampUtc: '2026-12-15T12:00:00.000Z'
  };
  const a = buildConsentEvent({ ...input, consentText: 'Consent A' });
  const b = buildConsentEvent({ ...input, consentText: 'Consent B' });
  assert.notEqual(a.payloadSha256, b.payloadSha256);
  assert.notEqual(a.hash, b.hash);
});

test('refuses incomplete consent records', () => {
  assert.throws(() => buildConsentEvent({ envelopeId: 'env-1' }), /required/);
});
