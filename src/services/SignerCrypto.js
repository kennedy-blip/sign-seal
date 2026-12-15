import { getPublicKeyAsync, signAsync, verifyAsync } from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { randomBytes, bytesToHex, hexToBytes } from '@noble/hashes/utils';

const encoder = new TextEncoder();
const ITERATIONS = 310000;

function requirePassphrase(passphrase) {
  if (typeof passphrase !== 'string' || passphrase.length < 12) {
    throw new Error('Use a local key passphrase with at least 12 characters.');
  }
}

async function deriveWrappingKey(passphrase, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function createEncryptedSignerKey(passphrase) {
  requirePassphrase(passphrase);
  const privateKey = randomBytes(32);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  try {
    const publicKey = await getPublicKeyAsync(privateKey);
    const wrappingKey = await deriveWrappingKey(passphrase, salt);
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrappingKey, privateKey);
    return {
      publicKeyHex: bytesToHex(publicKey),
      saltHex: bytesToHex(salt),
      ivHex: bytesToHex(iv),
      encryptedPrivateKeyHex: bytesToHex(new Uint8Array(encrypted)),
      kdf: 'PBKDF2-SHA256',
      iterations: ITERATIONS,
      cipher: 'AES-256-GCM'
    };
  } finally {
    privateKey.fill(0);
  }
}

export async function signWithEncryptedSignerKey(eventHash, session, passphrase) {
  requirePassphrase(passphrase);
  if (!session?.saltHex || !session?.ivHex || !session?.encryptedPrivateKeyHex) {
    throw new Error('Encrypted signer key material is incomplete.');
  }
  let privateKey;
  try {
    const wrappingKey = await deriveWrappingKey(passphrase, hexToBytes(session.saltHex));
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: hexToBytes(session.ivHex) },
      wrappingKey,
      hexToBytes(session.encryptedPrivateKeyHex)
    );
    privateKey = new Uint8Array(decrypted);
    const signature = await signAsync(hexToBytes(eventHash), privateKey);
    const valid = await verifyAsync(signature, hexToBytes(eventHash), hexToBytes(session.publicKeyHex));
    if (!valid) throw new Error('Ed25519 self-verification failed.');
    return bytesToHex(signature);
  } catch (error) {
    if (error?.name === 'OperationError') throw new Error('The local key passphrase is incorrect.');
    throw error;
  } finally {
    privateKey?.fill(0);
  }
}

export async function verifyConsentProof(eventHash, publicKeyHex, signatureHex) {
  try {
    return await verifyAsync(hexToBytes(signatureHex), hexToBytes(eventHash), hexToBytes(publicKeyHex));
  } catch {
    return false;
  }
}

export function sha256Hex(bytes) {
  return bytesToHex(sha256(bytes));
}
