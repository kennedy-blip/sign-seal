import { zipSync, strToU8 } from 'fflate';
import { sha256Hex, verifyConsentProof } from './SignerCrypto.js';
import { merkleRoot, verifyAuditChain } from './AuditChain.js';
import { listRecords } from './VaultStorage.js';

function jsonBytes(value) {
  return strToU8(JSON.stringify(value, null, 2));
}

export async function createEvidencePackage(envelope) {
  if (!envelope?.id || !envelope?.sourceAssetId) throw new Error('A saved envelope is required.');
  const [assets, allEvents] = await Promise.all([
    listRecords('document_assets'),
    listRecords('audit_events')
  ]);
  const asset = assets.find((item) => item.id === envelope.sourceAssetId);
  if (!asset) throw new Error('The original document is missing from this device vault.');

  const documentBytes = new Uint8Array(asset.bytes);
  const documentSha256 = sha256Hex(documentBytes);
  const events = allEvents
    .filter((event) => event.envelopeId === envelope.id)
    .sort((a, b) => a.sequence - b.sequence);
  const hashes = events.map((event) => event.hash);
  const root = merkleRoot(hashes);
  const head = events.at(-1)?.hash;
  const chainVerification = verifyAuditChain(events, head, root);
  const signatureChecks = await Promise.all(events.map(async (event) => ({
    eventId: event.eventId,
    present: Boolean(event.signatureHex && event.signerPublicKeyHex),
    valid: Boolean(event.signatureHex && event.signerPublicKeyHex) && await verifyConsentProof(event.hash, event.signerPublicKeyHex, event.signatureHex)
  })));
  const verification = {
    ...chainVerification,
    signatures: signatureChecks,
    allPresentSignaturesValid: signatureChecks.every((item) => item.present && item.valid)
  };
  const createdAt = new Date().toISOString();

  const manifest = {
    format: 'SIGN-SEAL-EVIDENCE-PACKAGE',
    formatVersion: 1,
    exportedAtDeviceUtc: createdAt,
    timestampSource: 'DEVICE_CLOCK',
    envelope: {
      id: envelope.id,
      title: envelope.title,
      state: envelope.state,
      createdAt: envelope.createdAt,
      pageCount: envelope.pageCount,
      signerCount: (envelope.signers || []).length,
      fieldCount: (envelope.fields || []).length
    },
    sourceDocument: {
      fileName: asset.name || 'source.pdf',
      mimeType: asset.mimeType || 'application/pdf',
      sha256: documentSha256,
      byteLength: documentBytes.byteLength
    },
    audit: {
      eventCount: events.length,
      chainHead: head || null,
      merkleRoot: root,
      verification
    },
    evidenceStatus: !events.length ? 'PREPARATION_ONLY_NO_AUDIT_EVENTS' : (verification.valid && verification.allPresentSignaturesValid ? 'AUDIT_CHAIN_AND_EVENT_SIGNATURES_CHECKED' : 'AUDIT_CHAIN_OR_SIGNATURE_CHECK_FAILED'),
    limitations: [
      'Signer names and roles are self-attested and are not identity-verified.',
      'Timestamps are device-reported and are not trusted timestamps.',
      'A valid hash chain detects changes relative to the included records; it does not prove who created them.',
      'The source PDF is included unchanged; visible field preparation is separate from a standards-based PDF digital signature.',
      'This package does not guarantee legal enforceability.'
    ]
  };

  const files = {
    'manifest.json': jsonBytes(manifest),
    'document/source.pdf': documentBytes,
    'audit/events.json': jsonBytes(events),
    'audit/verification.json': jsonBytes(verification),
    'README.txt': strToU8([
      'SIGN-SEAL EVIDENCE PACKAGE',
      '',
      'This archive contains the source PDF, envelope metadata and locally recorded audit events.',
      'Review manifest.json and audit/verification.json before relying on the included records.',
      '',
      'Trust limitations:',
      '- Signer identity is self-attested, not independently verified.',
      '- Timestamps are device-reported, not trusted timestamps.',
      '- Hash-chain verification detects modification of the included event sequence; it does not establish authorship.',
      '- No standards-based PDF digital signature is created by this package.',
      '- Legal enforceability is not guaranteed.'
    ].join('\n'))
  };
  return { bytes: zipSync(files, { level: 6 }), manifest };
}
