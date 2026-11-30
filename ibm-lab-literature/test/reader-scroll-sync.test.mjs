import test from "node:test";
import assert from "node:assert/strict";
import { createPdfScrollSync, pdfPosition } from "../client/src/reader/reader-scroll-sync.js";

function makeFlow(pageCount, { clientHeight = 800, pageHeight = 1000 } = {}) {
	const children = Array.from({ length: pageCount }, (_, index) => ({
		offsetTop: index * pageHeight,
		offsetHeight: pageHeight,
		dataset: { pdfPage: String(index + 1) }
	}));
	return {
		children,
		clientHeight,
		clientWidth: 800,
		scrollTop: 0,
		scrollHeight: pageCount * pageHeight,
		querySelector: () => null
	};
}

function createSync(flowRef) {
	const published = [];
	const sync = createPdfScrollSync({
		flowFor: side => (side === "original" ? flowRef.current : undefined),
		linked: () => false,
		onPosition: positions => published.push(positions.original),
		requestFrame: callback => {
			callback();
			return 0;
		},
		cancelFrame: () => {}
	});
	return { sync, published };
}

test("setAnchor 不写入仍挂载的 SI 滚动条，切回正文后恢复到原页码", () => {
	const flowRef = { current: makeFlow(2) };
	const { sync, published } = createSync(flowRef);
	sync.setAnchor("original", { page: 10, fraction: 0.4 });
	assert.equal(flowRef.current.scrollTop, 0);
	assert.deepEqual(published.at(-1), { page: 10, fraction: 0.4 });
	flowRef.current = makeFlow(20);
	sync.restore("original");
	const restored = pdfPosition(flowRef.current);
	assert.equal(restored.page, 10);
	assert.ok(Math.abs(restored.fraction - 0.4) < 1e-6);
});

test("move 会把页码截断到旧文档页数，setAnchor 保留原页码", () => {
	const flowRef = { current: makeFlow(2) };
	const { sync } = createSync(flowRef);
	sync.move("original", { page: 10, fraction: 0 });
	assert.equal(pdfPosition(flowRef.current).page, 2);
	const clampedTop = flowRef.current.scrollTop;
	sync.setAnchor("original", { page: 10, fraction: 0 });
	assert.equal(flowRef.current.scrollTop, clampedTop);
	const paper = makeFlow(20);
	flowRef.current = paper;
	sync.restore("original");
	assert.equal(pdfPosition(paper).page, 10);
});
