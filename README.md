# SIGN-SEAL

**Local-first document preparation and evidence workspace.** SIGN-SEAL is built with Vue 3.5 and JavaScript, with Rust and Go parity targets and a Capacitor Android shell.

## Current capabilities

- Import PDF documents into a five-store IndexedDB vault on the current device.
- Generate a clearly marked, fictional two-page demo PDF.
- Preview PDFs locally with page navigation.
- Place signature, initials, date, and text field outlines using normalized page coordinates.
- Record an explicit signer acknowledgement as a self-attested, device-local audit event.
- Generate an Ed25519 key per consent event; encrypt its private key in the local vault with a passphrase-derived AES-256-GCM key (PBKDF2-SHA-256). The event signature proves possession of that local key, not real-world identity.
- Hash-link audit events and verify event sequence, predecessor hashes, event hashes, and Merkle root.
- Export a prepared PDF with field outlines (not a signed PDF).
- Export a portable ZIP containing the source PDF, envelope metadata, audit events, Ed25519 signature checks, verification report, and trust limitations.
- Use the Android share sheet for prepared PDFs and evidence ZIPs; browser builds download them.
- Install as an offline-capable PWA. The app shell and static assets are precached; document work remains local.

## Important trust boundaries

SIGN-SEAL does **not** independently verify real-world signer identity. Names and roles are self-attested. Timestamps are device-reported, not trusted timestamps. A valid local hash chain detects changes to the included event sequence. An Ed25519 event signature proves possession of the corresponding locally generated key, but does not bind that key to a verified person or prevent an administrator from replacing the entire local vault. Prepared PDF export draws field outlines only; it does not apply a standards-based PDF digital signature. Evidence ZIP export does not guarantee legal enforceability.

Do not treat a local consent event as a verified electronic signature or rely on this build for legally significant signing without independent security, legal, and interoperability review.

## Local development

Requirements: Node.js 20+, npm, Rust stable, Go 1.22+, and Java 17 for Android builds.

```sh
npm ci
npm run test:js
npm run audit:stack
npm run build
cargo test --manifest-path backend/rust/Cargo.toml
(cd backend/go && go test ./...)
```

## Android debug APK

The GitHub Actions workflow generates the Capacitor Android project, syncs the web build, and runs `assembleDebug`. Download the `sign-seal-builds` artifact from the latest successful Actions run. This is a **debug APK**, not a Play Store-signed release build. Release signing credentials and release automation are not configured yet.

## Architecture

- `src/services/VaultStorage.js`: exactly five IndexedDB stores.
- `src/services/AuditChain.js`: canonical event hashing, append-chain validation, and Merkle root.
- `src/services/SignerWorkflow.js`: explicit self-attested consent recording, encrypted local Ed25519 key material, and an atomic IndexedDB transaction.
- `src/services/EvidenceExport.js`: portable evidence ZIP generation.
- `src/services/DocumentService.js`: demo PDF, inspection, and visible field-outline export.
- `src/services/ShareService.js`: native Android sharing with browser download fallback.
- `backend/rust` and `backend/go`: geometry parity targets and tests.

The application is designed to work without an account or default server connection. Imported files, signer declarations, and audit records remain in the browser/device vault unless the user explicitly exports or shares them.
