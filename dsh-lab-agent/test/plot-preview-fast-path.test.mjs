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

	// Every geometry change must remeasure the native layers without a vector export.
	for(const source of [sessionSrc,jobSrc]){
		assert.doesNotMatch(source,/svg|pngOnly/i);
		assert.match(source,/await native_scene\(call,graph,spec/);
	}
	assert.match(sessionSrc,/series_commands\(spec,spec\['yCols'\]\)/);
	assert.match(jobSrc,/page_text_bounds\(output\/'figure.pdf'\)/);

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

test("axis-title ink refinement keeps the Origin anchor separate from the drawn text box", async () => {
	const editorSrc = await readFile(fileURLToPath(new URL("../scripts/runtime/plot_editor.py", import.meta.url)), "utf8");
	// Drags must offset the reported anchor; overwriting boxes with ink would add
	// Origin's automatic label offset again on the first move.
	assert.match(editorSrc, /frame\.setdefault\('ink',\{\}\)\['axis-title:'\+axis\]/);
	assert.doesNotMatch(editorSrc, /box\.update\(x=\(x-frame\['left'\]\)/);
});
