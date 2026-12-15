import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8, unzipSync } from 'fflate';
import { sha256Hex } from './SignerCrypto.js';
import { merkleRoot } from './AuditChain.js';
import { verifyEvidenceArchive } from './EvidenceVerify.js';
function archive(sourceBytes) {
  const manifest = { format: 'SIGN-SEAL-EVIDENCE-PACKAGE', sourceDocument: { sha256: sha256Hex(sourceBytes) }, audit: { eventCount: 0, chainHead: null, merkleRoot: merkleRoot([]) } };
  return zipSync({
    'manifest.json': strToU8(JSON.stringify(manifest)),
    'audit/events.json': strToU8(JSON.stringify([])),
    'document/source.pdf': sourceBytes
  });
}
test('verifies a preparation-only evidence archive and document hash', async () => {
  const result = await verifyEvidenceArchive(archive(new Uint8Array([1, 2, 3])));
  assert.equal(result.valid, true);
  assert.equal(result.documentHashMatches, true);
  assert.equal(result.signedEventCount, 0);
});
test('detects a source document changed after evidence export', async () => {
  const files = unzipSync(archive(new Uint8Array([1, 2, 3])));
  files['document/source.pdf'] = new Uint8Array([9, 9, 9]);
  const result = await verifyEvidenceArchive(zipSync(files));
  assert.equal(result.valid, false);
  assert.equal(result.documentHashMatches, false);
});
