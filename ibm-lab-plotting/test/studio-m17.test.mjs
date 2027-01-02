import assert from 'node:assert/strict';
import test from 'node:test';
import { audit } from '../scripts/studio-m17-audit.mjs';

const panels = visual => Array.from({ length: 4 }, () => ({ visual }));
const entry = index => ({
  index, engineering: true, types: ['line','step','bar','scatter'],
  sources: ['a','b','c','d'], panels: panels(false), metrics: { displayError: 0 },
});

test('M17 preserves native scores, failed engineering and missing exports', () => {
  const rows = [entry(0), entry(1), entry(2), entry(3)];
  rows[1].engineering = false;
  delete rows[2].metrics;
  rows[2].panels = panels(true);
  delete rows[3].panels;
  const { raw, companion } = audit(rows, [panels(true), panels(true), null, null]);
  assert.equal(raw.panelCounts.dual, 4);
  assert.equal(companion.panelCounts.n, 16);
  assert.equal(companion.panelCounts.visual, 12);
  assert.equal(companion.panelCounts.dual, 8);
  assert.equal(companion.projectCounts.dual, 2);
  assert.equal(rows[0].panels[0].visual, false);
});

test('M17 rejects incomplete replay and unexpected copies', () => {
  assert.throws(() => audit([entry(0)], []));
  assert.throws(() => audit([entry(0)], [null]));
  assert.throws(() => audit([entry(0)], [panels(true).slice(1)]));
  assert.throws(() => audit([{ ...entry(0), metrics: {} }], [panels(true)]));
});
