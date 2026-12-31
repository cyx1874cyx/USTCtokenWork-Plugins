import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, summarize } from '../scripts/studio-m10-report.mjs';

const project = index => ({
  index, engineering: true, types: ['solid','dashed','dotted','dashdot'],
  sources: ['a','b','c','d'], panels: Array.from({length:4}, () => ({ visual:true, display:true })),
});

test('M10 retains rejected exports and separates project, visual and display checks', () => {
  const cases = Array.from({length:4}, (_,i) => project(i));
  delete cases[0].panels;
  cases[0].engineering = cases[1].engineering = false;
  cases[2].panels[1].display = false;
  cases[3].panels[3].visual = false;
  const {projectCounts:p, panelCounts:q, strata} = aggregate(cases);
  assert.deepEqual([p.n,p.engineering,p.visual,p.dual,p.robust], [4,2,2,1,0]);
  assert.deepEqual([q.n,q.engineering,q.visual,q.dual,q.robust], [16,8,11,7,6]);
  assert.equal(strata.dashed.robust,1);
  assert.throws(() => aggregate([cases[1]]));
});

test('M10 requires Wilson lower bound even when point estimate exceeds 95%', () => {
  const rows = Array.from({length:48}, () => ({dual:true, robust:true}));
  assert.equal(summarize(rows).stableRobust,true);
  rows[0].robust = false;
  const result = summarize(rows);
  assert.equal(result.stable,true);
  assert.equal(result.stableRobust,false);
  assert.ok(result.robustLower > .89 && result.robustLower < .90);
});
