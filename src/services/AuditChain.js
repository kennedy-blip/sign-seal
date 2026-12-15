import { sha256 } from '@noble/hashes/sha256';
import { utf8ToBytes, bytesToHex, hexToBytes, concatBytes } from '@noble/hashes/utils';

export const ZERO_HASH = '0'.repeat(64);
const DOMAIN = concatBytes(utf8ToBytes('SIGN-SEAL-AUDIT-EVENT-V1'), new Uint8Array([0]));
const encoder = new TextEncoder();

function u32(n) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, false);
  return b;
}
function u64(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('sequence must be a non-negative safe integer');
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, BigInt(n), false);
  return b;
}

export function canonicalEventBytes(event) {
  const strings = [
    'envelopeId', 'eventId', 'timestampUtc', 'timestampSource', 'actorId',
    'actorDisplayName', 'actorRole', 'action', 'documentSha256', 'payloadSha256',
    'previousHash', 'consentVersion', 'signerPublicKeyHex'
  ];
  return concatBytes(
    DOMAIN,
    u64(event.sequence),
    ...strings.flatMap((key) => {
      const bytes = encoder.encode(String(event[key] ?? ''));
      return [u32(bytes.length), bytes];
    })
  );
}

export function hashAuditEvent(event) {
  return bytesToHex(sha256(canonicalEventBytes(event)));
}

export function merkleRoot(hashes) {
  if (!hashes.length) return bytesToHex(sha256(encoder.encode('SIGN-SEAL-MERKLE-EMPTY-V1')));
  let layer = hashes.map((hash) => sha256(concatBytes(new Uint8Array([0]), hexToBytes(hash))));
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) {
      next.push(sha256(concatBytes(new Uint8Array([1]), layer[i], layer[i + 1] ?? layer[i])));
    }
    layer = next;
  }
  return bytesToHex(layer[0]);
}

export function verifyAuditChain(events, expectedHead, expectedRoot) {
  let previous = ZERO_HASH;
  const hashes = [];
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i];
    if (event.sequence !== i + 1 || event.previousHash !== previous) {
      return { valid: false, reason: 'Sequence or predecessor mismatch', index: i };
    }
    const hash = hashAuditEvent(event);
    if (event.hash !== hash) return { valid: false, reason: 'Event hash mismatch', index: i };
    previous = hash;
    hashes.push(hash);
  }
  if (expectedHead && previous !== expectedHead) return { valid: false, reason: 'Chain head mismatch' };
  const root = merkleRoot(hashes);
  if (expectedRoot && root !== expectedRoot) return { valid: false, reason: 'Merkle root mismatch' };
  return { valid: true, head: previous, merkleRoot: root, eventCount: events.length };
}
