import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoPdf, inspectPdf, exportVisiblePdf } from './DocumentService.js';

test('generates a two-page demo PDF and preserves pages after field export', async () => {
  const source = await createDemoPdf();
  const before = await inspectPdf(source);
  assert.equal(before.pageCount, 2);
  const prepared = await exportVisiblePdf(source, [{
    id: 'field-1', type: 'signature', pageIndex: 0,
    rectPpm: { x0: 100000, y0: 100000, x1: 450000, y1: 190000 },
    value: ''
  }]);
  const after = await inspectPdf(prepared);
  assert.equal(after.pageCount, 2);
  assert.ok(prepared.byteLength > source.byteLength);
});

test('rejects malformed PDF bytes', async () => {
  await assert.rejects(() => inspectPdf(new Uint8Array([1, 2, 3, 4])));
});
