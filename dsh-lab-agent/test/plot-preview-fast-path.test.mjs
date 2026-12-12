import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

test("plot_session and plot_job use single-pass preview exports without geometry-check or full-tier bootstrap", async () => {
	const sessionSrc = await readFile(fileURLToPath(new URL("../scripts/runtime/plot_session.py", import.meta.url)), "utf8");
	const jobSrc = await readFile(fileURLToPath(new URL("../scripts/runtime/plot_job.py", import.meta.url)), "utf8");

	// Initial/structural preview must respect tier='preview' rather than forcing tier='full'.
	assert.match(sessionSrc, /tier='preview' if args\.get\('tier'\)=='preview' else 'full'/);
	assert.match(sessionSrc, /initial=await render_origin\(\{\*\*args,'tier':tier,'_retain':True\}\)/);

	// Incremental preview path combines mutations + single PNG and only reuses cached SVG
	// when series edits preserve plotted geometry (not barGap/boxWidth/symbolSize/symbolKind).
	assert.match(sessionSrc, /def series_geometry_preserved\(old_spec,new_spec,changed\):/);
	assert.match(sessionSrc, /pure_series_visual=fast and changed<=series_visual and series_geometry_preserved\(old\['spec'\],spec,changed\)/);
	assert.match(sessionSrc, /reuse_svg=pure_series_visual and cached_svg_path is not None/);

	// render_origin preview branch retains session and avoids stabilize_geometry double-PNG loop.
	const previewSlice = jobSrc.slice(jobSrc.indexOf("if args.get('tier')=='preview':"), jobSrc.indexOf("if fixed_layout:"));
	assert.ok(previewSlice.length > 0);
	assert.doesNotMatch(previewSlice, /stabilize_geometry\(/);
	assert.match(previewSlice, /if args\.get\('_retain'\):/);
	assert.match(previewSlice, /'importValidated':import_validated/);

	// Incremental full export must validate preview-created sessions before saving PDF/OPJU.
	assert.match(sessionSrc, /if not old\.get\('importValidated'\):\s+await validate_imported_sheet\(/);
	assert.match(sessionSrc, /old\['importValidated'\]=True/);

	// In-place fast preview executes mutations and export in a single win -o round trip without switching folder/window.
	assert.match(sessionSrc, /in_place_preview=args\.get\('tier'\)=='preview' and fast and 'pageFit' not in changed/);
	assert.match(sessionSrc, /if not in_place_preview:/);
	assert.match(sessionSrc, /if in_place_preview:/);
});
