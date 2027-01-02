// Audit the two PDF outputs separately using the unchanged M10 aggregation.
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { aggregate } from './studio-m10-report.mjs';

export function audit(entries, copies) {
  if (entries.length !== copies.length) throw new Error('Missing project slot');
  const raw = aggregate(entries);
  const companion = aggregate(entries.map((entry, i) => {
    const panels = copies[i];
    const expected = entry.metrics?.displayError != null && !!entry.panels;
    if (expected !== (panels != null) ||
        (expected && (!Array.isArray(panels) || panels.length !== 4))) {
      throw new Error(`Inconsistent display result for project ${i}`);
    }
    return expected ? { ...entry, panels } : entry;
  }));
  const counts = ({ panelCounts, projectCounts }) => ({ panelCounts, projectCounts });
  return { raw: counts(raw), companion: counts(companion) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const load = path => JSON.parse(readFileSync(path, 'utf8'));
  const folders = Array.from({ length: 48 }, (_, i) => 'run' + String(i).padStart(2, '0'));
  const entries = folders.map(dir => load(dir + '/result.json'));
  const inputs = load('inputs.json');
  if (inputs.length !== 192 || entries.flatMap(e => e.sources).some((s, i) => s !== inputs[i].key))
    throw new Error('Source order mismatch');
  const copies = folders.map(dir => {
    const path = dir + '/display.json';
    return existsSync(path) ? load(path) : null;
  });
  console.log(JSON.stringify(audit(entries, copies), null, 2));
}
