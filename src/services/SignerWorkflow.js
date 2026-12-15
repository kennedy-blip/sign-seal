import { sha256Hex } from './SignerCrypto.js';
import { createEncryptedSignerKey, signWithEncryptedSignerKey } from './SignerCrypto.js';
import { hashAuditEvent, verifyAuditChain, ZERO_HASH } from './AuditChain.js';
import { listRecords, openVault } from './VaultStorage.js';

const CONSENT_VERSION = 'SIGN-SEAL-CONSENT-1';

export function buildConsentEvent({
  envelopeId, signerId, displayName, documentBytes, consentText,
  signerPublicKeyHex = '', sequence = 1, previousHash = ZERO_HASH,
  timestampUtc = new Date().toISOString()
}) {
  if (!envelopeId || !signerId || !displayName?.trim() || !consentText?.trim()) {
    throw new Error('Envelope, signer name, and explicit consent text are required.');
  }
  const payload = {
    consentAccepted: true,
    consentText,
    identityAssurance: 'SELF_ATTESTED',
    evidenceClass: 'LOCAL_CONSENT_RECORD'
  };
  const payloadSha256 = sha256Hex(new TextEncoder().encode(JSON.stringify(payload)));
  const event = {
    sequence, envelopeId, eventId: crypto.randomUUID(), timestampUtc,
    timestampSource: 'DEVICE_CLOCK', actorId: signerId,
    actorDisplayName: displayName.trim(), actorRole: 'Signer',
    action: 'SIGNER_CONSENT_RECORDED',
    documentSha256: sha256Hex(new Uint8Array(documentBytes)),
    payloadSha256, previousHash, consentVersion: CONSENT_VERSION,
    signerPublicKeyHex, ...payload
  };
  event.hash = hashAuditEvent(event);
  return event;
}

export async function recordSignerConsent({ envelopeId, displayName, documentBytes, consentAccepted, passphrase }) {
  if (consentAccepted !== true) throw new Error('Consent must be explicitly accepted.');
  if (!displayName?.trim()) throw new Error('Enter the signer display name.');
  const signerId = crypto.randomUUID();
  const consentText = 'I confirm that I reviewed this document and intend to record my acknowledgement in this local SIGN-SEAL workspace. I understand that my name is self-attested, the time is device-reported, and this record is not an identity-verified or standards-based PDF digital signature.';
  const keyMaterial = await createEncryptedSignerKey(passphrase);
  const snapshot = await listRecords('audit_events');
  const related = snapshot.filter((event) => event.envelopeId === envelopeId)
    .sort((a, b) => a.sequence - b.sequence);
  const current = verifyAuditChain(related);
  if (!current.valid) throw new Error('Existing audit chain failed verification: ' + current.reason);
  const previousHash = related.at(-1)?.hash || ZERO_HASH;
  const event = buildConsentEvent({
    envelopeId, signerId, displayName, documentBytes, consentText,
    signerPublicKeyHex: keyMaterial.publicKeyHex,
    sequence: related.length + 1, previousHash
  });
  event.signatureHex = await signWithEncryptedSignerKey(event.hash, keyMaterial, passphrase);
  const db = await openVault();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['audit_events', 'envelopes', 'signer_sessions'], 'readwrite');
    const eventStore = tx.objectStore('audit_events');
    const envelopeStore = tx.objectStore('envelopes');
    const sessionStore = tx.objectStore('signer_sessions');
    let envelope;
    let latestEvents;
    let loaded = 0;
    let result;
    let failure;

    const appendWhenReady = () => {
      loaded += 1;
      if (loaded !== 2) return;
      if (!envelope) {
        failure = new Error('Envelope was not found in the local vault.');
        tx.abort();
        return;
      }
      const latest = latestEvents.filter((item) => item.envelopeId === envelopeId)
        .sort((a, b) => a.sequence - b.sequence);
      const check = verifyAuditChain(latest);
      const latestHead = latest.at(-1)?.hash || ZERO_HASH;
      if (!check.valid || latestHead !== previousHash || latest.length + 1 !== event.sequence) {
        failure = new Error('Audit chain changed while consent was being prepared. Retry the action.');
        tx.abort();
        return;
      }
      const signer = {
        id: signerId, displayName: displayName.trim(), role: 'Signer',
        order: (envelope.signers || []).length + 1,
        status: 'consent_recorded', identityAssurance: 'SELF_ATTESTED',
        deliveryStatus: 'NOT_SENT', consentEventId: event.eventId,
        publicKeyHex: keyMaterial.publicKeyHex
      };
      const updatedEnvelope = {
        ...envelope, state: 'consent_recorded',
        signers: [...(envelope.signers || []), signer],
        updatedAt: new Date().toISOString()
      };
      eventStore.add(event);
      envelopeStore.put(updatedEnvelope);
      sessionStore.add({
        sessionId: signerId, signerId, ...keyMaterial,
        createdAt: new Date().toISOString(), storage: 'AES_GCM_ENCRYPTED'
      });
      result = { event, envelope: updatedEnvelope };
    };

    const eventsRequest = eventStore.getAll();
    eventsRequest.onsuccess = () => { latestEvents = eventsRequest.result; appendWhenReady(); };
    const envelopeRequest = envelopeStore.get(envelopeId);
    envelopeRequest.onsuccess = () => { envelope = envelopeRequest.result; appendWhenReady(); };

    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onerror = () => { db.close(); reject(failure || tx.error || new Error('Unable to record local consent.')); };
    tx.onabort = () => { db.close(); reject(failure || tx.error || new Error('Consent transaction was cancelled.')); };
  });
}
