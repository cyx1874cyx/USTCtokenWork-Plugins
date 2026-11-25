/**
 * iBM Lab 文献综述 — 申请书文档模型（U08，纯函数）。契约见 contracts.js。
 *
 * 独立于全文整合版本：以 ReviewProposal（主智能体综合产出）+ 大纲章节 + 文献池 + 方向
 * 报告为输入，构建自包含的申请书 document 模型，供 export.js 的 kind="proposal" 序列化
 * 分支（Markdown/DOCX）消费。九段式申请书表单：标题、作者/单位/邮箱/ORCID/主页、拟投稿
 * 日期、选题重要性、更广泛意义、目标读者、已有综述与差异化、详细大纲（内容说明+关键文献）、
 * 统一编号参考文献（题名+DOI，缺失字段标「待补充」）。
 *
 * 编号规则（I1 守恒）：按首次出现顺序——已有综述引用 → 各章节关键文献 → 书目其余；
 * 书目 ≡ ∪章节关键文献（写入时已强制），导出绝不暗中追加方向报告文献。方向报告有效但
 * 未被正文引用的文献进显式「延伸阅读」列表（additionalReading），编号接续主书目 n+1..。
 * dedupBibliography 按 paperIdentityKey 去重（同身份一条，aliasPaperIds 记录别名），
 * 编号四处一致。绝不捏造文献：只引用池内真实 paperId，缺失行诚实占位。本模块无任何
 * 网络/模型/文件调用，纯派生。渲染标签/序列化器在 export.js（单向依赖，避免循环引用）。
 */

import { dedupBibliography, proposalLabels } from "./export.js";
import { paperIdentityKey } from "./contracts.js";

function isPlainObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function uniqueSorted(numbers) {
	return [...new Set(numbers.filter(value => Number.isFinite(value)))].sort((a, b) => a - b);
}

function stringArray(value) {
	return (Array.isArray(value) ? value : []).map(item => String(item ?? "").trim()).filter(Boolean);
}

/** 规范化作者行：{name, affiliation, email, orcid, homepage}，缺失留空（渲染时标待填写）。 */
function normalizeAuthors(authors) {
	return (Array.isArray(authors) ? authors : [])
		.map(item => isPlainObject(item)
			? {
				name: String(item.name ?? "").trim(),
				affiliation: String(item.affiliation ?? "").trim(),
				email: String(item.email ?? "").trim(),
				orcid: String(item.orcid ?? "").trim(),
				homepage: String(item.homepage ?? "").trim()
			}
			: { name: String(item ?? "").trim(), affiliation: "", email: "", orcid: "", homepage: "" })
		.filter(item => item.name || item.affiliation || item.email || item.orcid || item.homepage);
}

/**
 * 构建申请书文档模型（纯函数，Markdown/DOCX 共用）：只读 proposal + 大纲 + 文献池 +
 * 方向报告，不回读全文正文。返回自包含 document（kind="proposal"），供序列化器消费。
 * createdAt 绑定 proposal.updatedAt（编辑前重试逐字节一致）。
 */
export function buildProposalDocument({ review, proposal, papers = {}, sections = {} } = {}) {
	const language = proposal?.language === "en" ? "en" : "zh";
	const labels = proposalLabels(language);
	const template = isPlainObject(proposal?.proposalTemplate) ? proposal.proposalTemplate : null;
	// 编号顺序（I1）：已有综述引用 → 章节关键文献 → 书目其余；绝不追加方向报告文献。
	const orderedIds = [];
	const seen = new Set();
	const add = id => { const key = String(id ?? "").trim(); if (key && !seen.has(key)) { seen.add(key); orderedIds.push(key); } };
	for (const id of stringArray(proposal?.existingReviewPaperIds)) add(id);
	for (const section of proposal?.sections ?? []) for (const id of stringArray(section?.keyPaperIds)) add(id);
	for (const id of stringArray(proposal?.bibliographyPaperIds)) add(id);
	const bibliography = dedupBibliography(orderedIds.map(id => papers?.[id] ?? { id, title: "", identityKey: `missing:${id}` }));
	const numberByPaperId = new Map();
	const mainIdentityKeys = new Set();
	for (const entry of bibliography) {
		numberByPaperId.set(entry.paperId, entry.number);
		mainIdentityKeys.add(entry.identityKey);
		for (const alias of entry.aliasPaperIds ?? []) numberByPaperId.set(alias, entry.number);
	}
	const numberOf = id => numberByPaperId.get(String(id ?? "").trim()) ?? null;
	// 延伸阅读（显式列表）：方向报告有效但未被正文引用的文献，排除与主书目同身份者，编号接续 n+1..。
	const additionalIds = stringArray(proposal?.additionalReadingPaperIds).filter(id => {
		const paper = papers?.[id];
		const identityKey = paper ? (paper.identityKey || paperIdentityKey(paper)) : `missing:${id}`;
		return !mainIdentityKeys.has(identityKey) && !numberByPaperId.has(id);
	});
	const additionalReading = dedupBibliography(additionalIds.map(id => papers?.[id] ?? { id, title: "", identityKey: `missing:${id}` }), bibliography.length);

	// 模板驱动十进制标题编号（1/1.1/1.1.1，最多三级）：层级经大纲 parentId 链，序号按文档出现顺序。
	const maxLevel = [1, 2, 3].includes(template?.headingScheme?.maxLevel) ? template.headingScheme.maxLevel : 3;
	const decimalNumbering = template?.headingScheme?.style === "decimal";
	const depthOf = sectionId => {
		let depth = 1;
		let current = sections?.[sectionId];
		const guard = new Set();
		while (current?.parentId && sections?.[current.parentId] && !guard.has(current.parentId)) {
			guard.add(current.parentId);
			current = sections[current.parentId];
			depth += 1;
		}
		return depth;
	};
	const counters = [0, 0, 0];

	const formSections = (Array.isArray(proposal?.sections) ? proposal.sections : [])
		.filter(isPlainObject)
		.map(section => {
			const sectionId = section.sectionId ?? null;
			const keyPaperIds = stringArray(section.keyPaperIds);
			const depth = Math.min(depthOf(sectionId), maxLevel);
			let numberPath = null;
			if (decimalNumbering) {
				counters[depth - 1] += 1;
				for (let level = depth; level < counters.length; level += 1) counters[level] = 0;
				numberPath = counters.slice(0, depth).join(".");
			}
			return {
				sectionId,
				title: String(section.title ?? sections?.[sectionId]?.title ?? "").trim(),
				contentNote: String(section.contentNote ?? "").trim(),
				keyPaperIds,
				depth,
				numberPath,
				citations: uniqueSorted(keyPaperIds.map(numberOf).filter(value => value !== null))
			};
		});

	const existingReviewCitations = uniqueSorted(stringArray(proposal?.existingReviewPaperIds).map(numberOf).filter(value => value !== null));

	return {
		kind: "proposal",
		title: String(proposal?.title || review?.title || review?.requirements?.topic || labels.documentTitle).trim() || labels.documentTitle,
		documentTitle: labels.documentTitle,
		reviewId: review?.id ?? proposal?.reviewId ?? null,
		proposalId: proposal?.id ?? null,
		revisionId: null,
		createdAt: proposal?.updatedAt ?? proposal?.createdAt ?? null,
		language,
		form: {
			authors: normalizeAuthors(proposal?.authors),
			submissionDate: String(proposal?.submissionDate ?? "").trim(),
			importance: String(proposal?.importance ?? "").trim(),
			significance: String(proposal?.significance ?? "").trim(),
			readership: String(proposal?.readership ?? "").trim(),
			existingReviews: String(proposal?.existingReviews ?? "").trim(),
			existingReviewCitations
		},
		sections: formSections,
		bibliography,
		additionalReading,
		template,
		sectionCount: formSections.length,
		bibliographyCount: bibliography.length,
		additionalReadingCount: additionalReading.length,
		paperIds: bibliography.flatMap(entry => [entry.paperId, ...(entry.aliasPaperIds ?? [])]).sort((a, b) => String(a).localeCompare(String(b)))
	};
}