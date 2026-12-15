import { unzipSync, strFromU8 } from 'fflate';
import { sha256Hex, verifyConsentProof } from './SignerCrypto.js';
import { merkleRoot, verifyAuditChain } from './AuditChain.js';
export async function verifyEvidenceArchive(inputBytes) {
  const files = unzipSync(new Uint8Array(inputBytes));
  for (const path of ['manifest.json', 'audit/events.json', 'document/source.pdf']) {
    if (!files[path]) throw new Error('Evidence archive is missing ' + path);
  }
  const manifest = JSON.parse(strFromU8(files['manifest.json']));
  const events = JSON.parse(strFromU8(files['audit/events.json']));
  if (!Array.isArray(events)) throw new Error('Audit event file must contain an array.');
  const documentHashMatches = sha256Hex(files['document/source.pdf']) === manifest.sourceDocument?.sha256;
  const calculatedRoot = merkleRoot(events.map((event) => event.hash));
  const chain = verifyAuditChain(events, manifest.audit?.chainHead || undefined, manifest.audit?.merkleRoot || calculatedRoot);
  const countMatches = events.length === manifest.audit?.eventCount;
  const signedEvents = events.filter((event) => event.action === 'SIGNER_CONSENT_RECORDED');
  const signatureChecks = await Promise.all(signedEvents.map(async (event) => ({
    eventId: event.eventId,
    valid: Boolean(event.signatureHex && event.signerPublicKeyHex) &&
      await verifyConsentProof(event.hash, event.signerPublicKeyHex, event.signatureHex)
  })));
  const signaturesValid = signatureChecks.every((item) => item.valid);
  return {
    valid: chain.valid && documentHashMatches && countMatches && signaturesValid,
    documentHashMatches, countMatches, chain, signatureChecks,
    signedEventCount: signedEvents.length,
    trustNotice: 'Verification checks the included file hash, event hash chain, and signatures from locally generated keys. It does not verify signer identity, trusted time, or legal enforceability.'
  };
}
