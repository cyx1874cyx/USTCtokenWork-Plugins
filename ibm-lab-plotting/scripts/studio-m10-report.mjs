import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function summarize(rows) {
  const n = rows.length;
  if (!n) throw new Error('Empty cohort');
  const counts = { visual: 0, engineering: 0, display: 0, dual: 0, robust: 0 };
  for (const row of rows) {
    for (const k in counts) if (row[k]) counts[k]++;
  }
  const lower = count => {
    const p = count / n, z = 1.95996398454;
    return Math.max(0, (p + z*z/(2*n) - z*Math.sqrt((p*(1-p) + z*z/(4*n))/n)) / (1+z*z/n));
  };
  const meets = count => count/n >= .95 && lower(count) >= .9;
  return { n, ...counts, lower: lower(counts.dual), robustLower: lower(counts.robust),
    stable: meets(counts.dual), stableRobust: meets(counts.robust) };
}

export function aggregate(results) {
  const projects = [], panels = [];
  for (const [index, entry] of results.entries()) {
    if (entry.index !== index || entry.sources.length !== 4 || entry.types.length !== 4)
      throw new Error('Unexpected M10 order or panel count');
    const engineering = entry.engineering === true;
    const group = entry.types.map((type, j) => {
      const score = entry.panels?.[j];
      const visual = score?.visual === true, display = score?.display === true;
      return { id: index*4+j+1, type, source: entry.sources[j], score, engineering, visual, display,
        dual: engineering && visual, robust: engineering && visual && display };
    });
    panels.push(...group);
    const all = key => group.every(p => p[key]);
    projects.push({ index, engineering, visual: all('visual'), display: all('display'),
      dual: all('dual'), robust: all('robust'), reason: entry.reason });
  }
  const types = [...new Set(panels.map(p => p.type))];
  return { projects, panels, projectCounts: summarize(projects), panelCounts: summarize(panels),
    strata: Object.fromEntries(types.map(t => [t, summarize(panels.filter(p => p.type === t))])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const load = path => JSON.parse(readFileSync(path, 'utf8'));
  const manifest = load('inputs.json');
  const data = aggregate(Array.from({ length: 48 }, (_, i) => load('run'+String(i).padStart(2,'0')+'/result.json')));
  if (manifest.length !== 192 || data.panels.some((p, i) => p.source !== manifest[i].key))
    throw new Error('Result sources differ from locked input');
  writeFileSync('summary.json', JSON.stringify(data, null, 2));
  console.log(data.projectCounts, data.panelCounts);
}
