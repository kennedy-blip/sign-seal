import { getPublicKey, sign, verify } from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { randomBytes } from '@noble/hashes/utils';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
export async function createConsentProof(eventHash){
  const secretKey=randomBytes(32);
  try {
    const publicKey=await getPublicKey(secretKey);
    const signature=await sign(hexToBytes(eventHash),secretKey);
    const valid=await verify(signature,hexToBytes(eventHash),publicKey);
    if(!valid) throw new Error('Generated Ed25519 proof failed self-verification');
    return {publicKeyHex:bytesToHex(publicKey),signatureHex:bytesToHex(signature),verified:true};
  } finally { secretKey.fill(0); }
}
export async function verifyConsentProof(eventHash,publicKeyHex,signatureHex){
  return verify(hexToBytes(signatureHex),hexToBytes(eventHash),hexToBytes(publicKeyHex));
}
export function sha256Hex(bytes){return bytesToHex(sha256(bytes));}