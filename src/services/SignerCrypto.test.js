import test from 'node:test';
import assert from 'node:assert/strict';
import { createEncryptedSignerKey, signWithEncryptedSignerKey, verifyConsentProof } from './SignerCrypto.js';

test('creates an encrypted Ed25519 key and verifies a signed audit hash', async () => {
  const passphrase = 'local-test-passphrase-2026';
  const session = await createEncryptedSignerKey(passphrase);
  const hash = 'a'.repeat(64);
  const signature = await signWithEncryptedSignerKey(hash, session, passphrase);
  assert.equal(await verifyConsentProof(hash, session.publicKeyHex, signature), true);
  assert.equal(await verifyConsentProof('b'.repeat(64), session.publicKeyHex, signature), false);
  await assert.rejects(() => signWithEncryptedSignerKey(hash, session, 'wrong-passphrase-000'), /incorrect/);
});

test('requires a sufficiently long local key passphrase', async () => {
  await assert.rejects(() => createEncryptedSignerKey('short'), /12 characters/);
});
