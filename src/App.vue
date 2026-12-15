<script setup>
import { computed, onMounted, ref } from 'vue';
import { createDemoPdf, inspectPdf, exportVisiblePdf } from './services/DocumentService.js';
import { putRecord, listRecords, deleteRecord } from './services/VaultStorage.js';
import { createEvidencePackage } from './services/EvidenceExport.js';
import { recordSignerConsent } from './services/SignerWorkflow.js';
import { shareOrDownload } from './services/ShareService.js';
import { verifyEvidenceArchive } from './services/EvidenceVerify.js';

const envelopes = ref([]);
const active = ref(null);
const notice = ref('Local vault ready');
const busy = ref(false);
const pageCount = ref(0);
const pageIndex = ref(0);
const pdfCanvas = ref(null);
const placingField = ref(false);
const fieldType = ref('signature');
const signerName = ref('');
const consentAccepted = ref(false);
const consentBusy = ref(false);
const signerPassphrase = ref('');
const verificationResult = ref(null);
const verifyBusy = ref(false);
const currentBytes = ref(null);
let pdfDocument = null;
let renderTask = null;

const activeTitle = computed(() => active.value?.title || 'Select a document');
const disclosure = 'SIGN-SEAL records signer-declared information, signature intent, and document-integrity evidence. It does not verify a signer’s real-world identity, provide a trusted timestamp, or guarantee legal enforceability. Laws and requirements vary by jurisdiction. Review them before relying on this workflow.';

async function refresh() {
  try { envelopes.value = await listRecords('envelopes'); }
  catch (error) { notice.value = error.message; }
}

async function makeDemo() {
  busy.value = true;
  try {
    const bytes = await createDemoPdf();
    const id = crypto.randomUUID();
    const assetId = crypto.randomUUID();
    await putRecord('document_assets', { id: assetId, name: 'sign-seal-demo.pdf', mimeType: 'application/pdf', bytes, createdAt: new Date().toISOString() });
    const envelope = {
      id, title: 'Generated demo agreement', state: 'draft', createdAt: new Date().toISOString(),
      sourceAssetId: assetId, pageCount: 2, pageOrder: [0, 1],
      signers: [{ id: crypto.randomUUID(), displayName: 'Alex Example', role: 'Signer', order: 1, status: 'pending', identityAssurance: 'SELF_ATTESTED', deliveryStatus: 'NOT_SENT' }],
      fields: [], deliveryStatus: 'NOT_SENT', demo: true
    };
    await putRecord('envelopes', envelope);
    await refresh();
    await openEnvelope(envelope);
    notice.value = 'Demo created locally. No network request was made.';
  } catch (error) { notice.value = error.message; }
  finally { busy.value = false; }
}

async function openEnvelope(envelope) {
  active.value = envelope;
  pdfDocument = null;
  pageIndex.value = 0;
  const assets = await listRecords('document_assets');
  const asset = assets.find((item) => item.id === envelope.sourceAssetId);
  if (!asset) { notice.value = 'Source document is missing from the local vault.'; return; }
  currentBytes.value = new Uint8Array(asset.bytes);
  const info = await inspectPdf(currentBytes.value);
  pageCount.value = info.pageCount;
  await renderCurrentPage();
}

async function renderCurrentPage() {
  if (!currentBytes.value || !pdfCanvas.value) return;
  try {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    if (!pdfDocument) pdfDocument = await pdfjs.getDocument({ data: currentBytes.value, disableWorker: true }).promise;
    const page = await pdfDocument.getPage(pageIndex.value + 1);
    const viewport = page.getViewport({ scale: 1.25 });
    const canvas = pdfCanvas.value;
    const context = canvas.getContext('2d');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    if (renderTask) { try { renderTask.cancel(); } catch {} }
    renderTask = page.render({ canvasContext: context, viewport });
    await renderTask.promise;
  } catch (error) {
    notice.value = 'PDF preview failed: ' + error.message;
  }
}

async function importFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  if (file.type !== 'application/pdf') { notice.value = 'This build currently imports PDF files only.'; return; }
  busy.value = true;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = await inspectPdf(bytes);
    const assetId = crypto.randomUUID();
    const envelope = {
      id: crypto.randomUUID(), title: file.name, state: 'draft', createdAt: new Date().toISOString(),
      sourceAssetId: assetId, pageCount: info.pageCount,
      pageOrder: Array.from({ length: info.pageCount }, (_, index) => index),
      signers: [], fields: [], deliveryStatus: 'NOT_SENT'
    };
    await putRecord('document_assets', { id: assetId, name: file.name, mimeType: file.type, bytes });
    await putRecord('envelopes', envelope);
    await refresh();
    await openEnvelope(envelope);
    notice.value = 'PDF imported into this device.';
  } catch (error) { notice.value = 'Import failed: ' + error.message; }
  finally { busy.value = false; event.target.value = ''; }
}

async function placeField(event) {
  if (!placingField.value || !active.value || !pdfCanvas.value) return;
  const rect = pdfCanvas.value.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
  const width = 0.24;
  const height = fieldType.value === 'signature' ? 0.075 : 0.045;
  const left = Math.max(0, Math.min(1 - width, x - width / 2));
  const top = Math.max(0, Math.min(1 - height, y - height / 2));
  const field = {
    id: crypto.randomUUID(), type: fieldType.value, pageIndex: pageIndex.value,
    rectPpm: {
      x0: Math.round(left * 1e6), x1: Math.round((left + width) * 1e6),
      y0: Math.round((1 - top - height) * 1e6), y1: Math.round((1 - top) * 1e6)
    },
    required: true, status: 'unassigned'
  };
  const updated = { ...active.value, fields: [...(active.value.fields || []), field], updatedAt: new Date().toISOString() };
  await putRecord('envelopes', updated);
  active.value = updated;
  envelopes.value = envelopes.value.map((item) => item.id === updated.id ? updated : item);
  placingField.value = false;
  notice.value = 'Field placed and saved locally. No signature has been applied.';
}

function fieldStyle(field) {
  const r = field.rectPpm;
  return {
    left: (r.x0 / 1e6 * 100) + '%',
    top: ((1 - r.y1 / 1e6) * 100) + '%',
    width: ((r.x1 - r.x0) / 1e6 * 100) + '%',
    height: ((r.y1 - r.y0) / 1e6 * 100) + '%'
  };
}

async function exportPreparedPdf() {
  if (!active.value || !currentBytes.value) return;
  const bytes = await exportVisiblePdf(currentBytes.value, active.value.fields || []);
  await shareOrDownload({
    bytes,
    filename: active.value.title.replace(/\.pdf$/i, '') + '-prepared.pdf',
    mimeType: 'application/pdf',
    title: 'Share prepared SIGN-SEAL PDF'
  });
  notice.value = 'Prepared PDF shared or downloaded with field outlines only. No signature was applied.';
}

async function verifyEvidenceFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  verifyBusy.value = true;
  verificationResult.value = null;
  try {
    verificationResult.value = await verifyEvidenceArchive(new Uint8Array(await file.arrayBuffer()));
    notice.value = verificationResult.value.valid ? 'Evidence checks passed for the included archive.' : 'Evidence verification found a mismatch. Review the report.';
  } catch (error) { notice.value = 'Evidence archive could not be verified: ' + error.message; }
  finally { verifyBusy.value = false; event.target.value = ''; }
}

async function recordConsent() {
  if (!active.value || !currentBytes.value || !signerName.value.trim() || !consentAccepted.value) return;
  consentBusy.value = true;
  try {
    const result = await recordSignerConsent({
      envelopeId: active.value.id,
      displayName: signerName.value,
      documentBytes: currentBytes.value,
      consentAccepted: consentAccepted.value,
      passphrase: signerPassphrase.value
    });
    active.value = result.envelope;
    envelopes.value = envelopes.value.map((item) => item.id === result.envelope.id ? result.envelope : item);
    signerName.value = '';
    consentAccepted.value = false;
    signerPassphrase.value = '';
    notice.value = 'Self-attested consent was recorded in the local hash-linked audit trail. No PDF signature was applied.';
  } catch (error) { notice.value = 'Consent record failed: ' + error.message; }
  finally { consentBusy.value = false; }
}

async function exportEvidencePackage() {
  if (!active.value) return;
  try {
    const { bytes, manifest } = await createEvidencePackage(active.value);
    await shareOrDownload({
      bytes,
      filename: active.value.title.replace(/\.pdf$/i, '') + '-evidence.zip',
      mimeType: 'application/zip',
      title: 'Share SIGN-SEAL evidence package'
    });
    notice.value = manifest.evidenceStatus === 'PREPARATION_ONLY_NO_AUDIT_EVENTS'
      ? 'Evidence package exported. It contains preparation metadata only; no signer audit events exist yet.'
      : 'Evidence package exported. Review its verification report and trust limitations.';
  } catch (error) { notice.value = 'Evidence export failed: ' + error.message; }
}

async function removeDemo(envelope) {
  if (!envelope.demo) return;
  await deleteRecord('envelopes', envelope.id);
  await refresh();
  if (active.value?.id === envelope.id) {
    active.value = null;
    currentBytes.value = null;
    pdfDocument = null;
    pageCount.value = 0;
  }
  notice.value = 'Demo envelope deleted.';
}

onMounted(refresh);
</script>

<template>
<div class="shell">
  <header class="topbar"><div class="brand"><span class="seal">S</span><div><b>SIGN-SEAL</b><small>DOCUMENT & EVIDENCE STUDIO</small></div></div><div class="status"><i></i> LOCAL ONLY <span>·</span> OFFLINE-FIRST</div></header>
  <main class="layout">
    <aside class="rail"><div class="eyebrow">WORKSPACE</div><button class="nav active">▦ <span>Envelopes</span></button><label class="nav verify-nav">◈ <span>Verify evidence</span><input type="file" accept=".zip,application/zip" hidden @change="verifyEvidenceFile"></label><div class="rail-foot">BUILD 70<br>DEVICE VAULT</div></aside>
    <section class="main">
      <div class="heading"><div><div class="eyebrow">YOUR PRIVATE WORKSPACE</div><h1>Documents, sealed locally.</h1><p>Prepare files and keep evidence on this device.</p></div><div class="actions"><label class="button secondary">Import PDF<input type="file" accept="application/pdf" hidden @change="importFile"></label><button class="button primary" :disabled="busy" @click="makeDemo">＋ New demo envelope</button></div></div>
      <div class="notice"><b>Trust & legal notice</b><p>{{disclosure}}</p></div>
      <div v-if="verificationResult" class="verification-panel">
        <div><b>{{verificationResult.valid ? "Evidence checks passed" : "Evidence mismatch detected"}}</b><p>{{verificationResult.trustNotice}}</p></div>
        <ul>
          <li>Document hash: {{verificationResult.documentHashMatches ? "MATCH" : "MISMATCH"}}</li>
          <li>Audit chain: {{verificationResult.chain.valid ? "VALID" : "INVALID"}}</li>
          <li>Event signatures: {{verificationResult.signedEventCount}} checked · {{verificationResult.signatureChecks.filter(item=>item.valid).length}} valid</li>
          <li>Event count: {{verificationResult.countMatches ? "MATCH" : "MISMATCH"}}</li>
        </ul>
        <button class="button secondary" @click="verificationResult=null">Close report</button>
      </div>
      <div class="workspace">
        <section class="documents"><div class="section-head"><h2>Recent envelopes</h2><span>{{envelopes.length}} LOCAL</span></div><div v-if="!envelopes.length" class="empty"><div class="empty-icon">▤</div><h3>Your workspace is clear</h3><p>Import a PDF or open a generated two-page demo to explore local document preparation.</p><button class="button primary" @click="makeDemo">Create demo envelope</button></div><button v-for="envelope in envelopes" :key="envelope.id" class="doc-row" :class="{chosen:active?.id===envelope.id}" @click="openEnvelope(envelope)"><span class="pdf-icon">PDF</span><span class="doc-meta"><b>{{envelope.title}}</b><small>{{envelope.pageCount}} pages · {{envelope.state}} · {{new Date(envelope.createdAt).toLocaleDateString()}}</small></span><span class="tag">{{envelope.demo?'DEMO':'DRAFT'}}</span></button></section>
        <section class="preview"><div class="section-head"><h2>{{activeTitle}}</h2><span v-if="active">PDF PREVIEW</span></div><div v-if="currentBytes" class="pdf-frame">
          <div class="page-toolbar"><button class="button secondary" :disabled="pageIndex===0" @click="pageIndex--;renderCurrentPage()">Previous</button><span>PAGE {{pageIndex+1}} / {{pageCount}}</span><button class="button secondary" :disabled="pageIndex>=pageCount-1" @click="pageIndex++;renderCurrentPage()">Next</button></div>
          <div class="field-toolbar"><select v-model="fieldType" aria-label="Field type"><option value="signature">Signature</option><option value="initials">Initials</option><option value="date">Date</option><option value="text">Text</option></select><button class="button primary" :class="{placing:placingField}" @click="placingField=!placingField">{{placingField?'Cancel placement':'＋ Place field'}}</button><span>{{(active.fields||[]).length}} FIELDS</span></div>
          <div class="page-scroll"><div class="page-stage" :class="{placing:placingField}"><canvas ref="pdfCanvas" @click="placeField"></canvas><div v-for="field in (active.fields||[]).filter(item=>item.pageIndex===pageIndex)" :key="field.id" class="field-marker" :style="fieldStyle(field)">{{field.type}}</div></div></div>
          <section class="consent-panel">
            <div><b>Signer self-attestation</b><p>Records an explicit local acknowledgement. This does not apply a PDF signature or verify identity.</p></div>
            <input v-model="signerName" placeholder="Signer display name" aria-label="Signer display name">
            <input v-model="signerPassphrase" type="password" minlength="12" autocomplete="off" placeholder="Local key passphrase (12+ chars)" aria-label="Local key passphrase"><label><input v-model="consentAccepted" type="checkbox"> I reviewed the document and agree to record this acknowledgement. The passphrase encrypts my local Ed25519 key.</label>
            <button class="button primary" :disabled="consentBusy || !signerName.trim() || signerPassphrase.length < 12 || !consentAccepted" @click="recordConsent">{{ consentBusy ? "Recording..." : "Record local consent" }}</button>
          </section>
          <div class="preview-actions"><button class="button secondary" @click="exportPreparedPdf">Export prepared PDF</button><button class="button secondary" @click="exportEvidencePackage">Export evidence ZIP</button><button v-if="active?.demo" class="button danger" @click="removeDemo(active)">Delete demo</button></div>
          <p class="preview-disclaimer">Field outlines are preparation metadata. Export does not create a signature or a standards-based PDF digital signature.</p>
        </div><div v-else class="preview-empty"><div class="doc-illustration">▤</div><b>Document canvas</b><span>Select an envelope to inspect its PDF.</span></div></section>
      </div>
      <div class="footer-note"><span>◉ Data stays on this device</span><span>NOT SENT — share manually</span><span>{{notice}}</span></div>
    </section>
  </main>
</div>
</template>
