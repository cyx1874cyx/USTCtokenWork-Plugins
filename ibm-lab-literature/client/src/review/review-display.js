/** Read-only projections shared by the review workbench and its tests. */
import { CITATION_FORMAT_OPTIONS, LENGTH_UNIT_OPTIONS } from './review-api.js';

const LENGTH_UNIT_LABELS = Object.fromEntries(LENGTH_UNIT_OPTIONS.map(option => [option.value, option.label]));

const PROPOSAL_PREVIEW_LABELS = {
	zh: { documentTitle: '综述申请书', authors: '作者与单位', submissionDate: '拟投稿日期', importance: '一、选题为何重要（当前时机）', significance: '二、更广泛的意义', readership: '三、目标读者', existingReviews: '四、已有综述与差异化', sections: '五、详细大纲与关键文献', bibliography: '参考文献', additionalReading: '延伸阅读（方向报告有效文献，未在正文引用）', contentNote: '内容说明', keyRefs: '关键文献', pending: '待补充', authorPending: '待填写', noSections: '（综合后生成详细大纲）' },
	en: { documentTitle: 'REVIEW PROPOSAL', authors: 'Authors & Affiliations', submissionDate: 'Intended Submission Date', importance: '1. Why This Topic Matters Now', significance: '2. Broader Significance', readership: '3. Target Readership', existingReviews: '4. Existing Reviews & Differentiation', sections: '5. Detailed Outline & Key References', bibliography: 'References', additionalReading: 'Additional reading (valid papers from direction reports, not cited in text)', contentNote: 'Content note', keyRefs: 'Key references', pending: 'to be added', authorPending: 'to be filled', noSections: '(detailed outline generated after synthesis)' }
};

function previewText(value) { return typeof value === 'string' ? value.trim() : ''; }
function previewIds(value) { return (Array.isArray(value) ? value : []).map(item => String(item ?? '').trim()).filter(Boolean); }

/**
 * 申请书统一编号（镜像后端首次出现顺序：已有综述→章节关键文献→书目）。
 * I1：书目≡章节关键文献并集，绝不暗中追加方向报告文献；延伸阅读编号接续主书目 n+1..。
 */
export function proposalNumbering(proposal) {
	const ordered = [];
	const seen = new Set();
	const add = id => { const key = String(id ?? '').trim(); if (key && !seen.has(key)) { seen.add(key); ordered.push(key); } };
	for (const id of previewIds(proposal?.existingReviewPaperIds)) add(id);
	for (const section of proposal?.sections ?? []) for (const id of previewIds(section?.keyPaperIds)) add(id);
	for (const id of previewIds(proposal?.bibliographyPaperIds)) add(id);
	const numberByPaperId = new Map();
	ordered.forEach((id, index) => numberByPaperId.set(id, index + 1));
	const additionalOrdered = [];
	for (const id of previewIds(proposal?.additionalReadingPaperIds)) {
		const key = String(id ?? '').trim();
		if (key && !seen.has(key)) { seen.add(key); additionalOrdered.push(key); numberByPaperId.set(key, ordered.length + additionalOrdered.length); }
	}
	return { ordered, numberByPaperId, additionalOrdered };
}

/** 十进制章节编号（镜像后端 proposal-document decimalNumbering：parentId 链 depth，封顶 maxLevel）。 */
export function proposalSectionNumbers(sections, outlineSections, template) {
	const decimal = template?.headingScheme?.style === 'decimal';
	const maxLevel = [1, 2, 3].includes(template?.headingScheme?.maxLevel) ? template.headingScheme.maxLevel : 3;
	const byId = new Map((outlineSections ?? []).map(row => [row.id, row]));
	const depthOf = sectionId => {
		let depth = 1;
		let current = byId.get(sectionId);
		const guard = new Set();
		while (current?.parentId && !guard.has(current.parentId)) {
			guard.add(current.parentId);
			current = byId.get(current.parentId);
			if (!current) break;
			depth += 1;
		}
		return Math.min(depth, maxLevel);
	};
	const counters = [0, 0, 0];
	const result = new Map();
	for (const section of sections ?? []) {
		const depth = depthOf(section?.sectionId);
		counters[depth - 1] += 1;
		for (let index = depth; index < counters.length; index += 1) counters[index] = 0;
		result.set(section?.sectionId ?? null, { numberPath: decimal ? counters.slice(0, depth).join('.') : null, depth });
	}
	return result;
}

function previewBibliographyEntry(paper, number, labels) {
	const title = previewText(paper?.title) || labels.pending;
	const authors = (Array.isArray(paper?.authors) ? paper.authors : []).map(a => typeof a === 'string' ? a : previewText(a?.name)).filter(Boolean);
	const meta = [previewText(paper?.journal), paper?.year ? String(paper.year) : ''].filter(Boolean).join(', ');
	const doi = previewText(paper?.doi);
	const lines = [`[${number}] ${title}`];
	lines.push(authors.length ? `作者: ${authors.join(', ')}` : `作者: ${labels.pending}`);
	if (meta) lines.push(meta);
	lines.push(doi ? `DOI: ${doi}` : `DOI: ${labels.pending}`);
	return lines.join('  \n');
}

/** 申请书九段式预览 Markdown（只读投影；权威产物为后端 DOCX 导出）。 */
export function proposalPreviewMarkdown(proposal, papersById = {}, outlineSections = []) {
	if (!proposal) return '';
	const labels = PROPOSAL_PREVIEW_LABELS[proposal.language === 'en' ? 'en' : 'zh'];
	const { ordered, numberByPaperId, additionalOrdered } = proposalNumbering(proposal);
	const numberOf = id => numberByPaperId.get(String(id ?? '').trim()) ?? null;
	const cites = ids => { const nums = [...new Set(previewIds(ids).map(numberOf).filter(n => n !== null))].sort((a, b) => a - b); return nums.length ? ` [${nums.join(', ')}]` : ''; };
	const sectionTitle = section => previewText(section?.title) || previewText(outlineSections.find(row => row.id === section?.sectionId)?.title) || labels.pending;
	const template = proposal.proposalTemplate ?? null;
	const sectionNumbers = proposalSectionNumbers(proposal.sections ?? [], outlineSections, template);
	const lines = [`# ${previewText(proposal.title) || labels.documentTitle}`, '', `*${labels.documentTitle}*`, ''];
	lines.push(`## ${labels.authors}`, '');
	const authors = Array.isArray(proposal.authors) ? proposal.authors : [];
	if (!authors.length) lines.push(`- ${labels.authorPending}`, '');
	else for (const author of authors) {
		const row = typeof author === 'string' ? { name: author } : (author ?? {});
		const parts = [previewText(row.name) || labels.authorPending, previewText(row.affiliation), previewText(row.email), previewText(row.orcid) ? `ORCID: ${previewText(row.orcid)}` : '', previewText(row.homepage)].filter(Boolean);
		lines.push(`- ${parts.join(' · ')}`);
	}
	if (authors.length) lines.push('');
	lines.push(`## ${labels.submissionDate}`, '', previewText(proposal.submissionDate) || labels.pending, '');
	for (const [field, heading] of [['importance', labels.importance], ['significance', labels.significance], ['readership', labels.readership], ['existingReviews', labels.existingReviews]]) {
		lines.push(`## ${heading}`, '', previewText(proposal[field]) || labels.pending, '');
		if (field === 'existingReviews' && previewIds(proposal.existingReviewPaperIds).length) lines.push(`关键文献${cites(proposal.existingReviewPaperIds)}`, '');
	}
	lines.push(`## ${labels.sections}`, '');
	const sections = Array.isArray(proposal.sections) ? proposal.sections : [];
	if (!sections.length) lines.push(labels.noSections, '');
	else for (const section of sections) {
		const numbering = sectionNumbers.get(section?.sectionId ?? null);
		const level = numbering?.depth ?? 1;
		const prefix = numbering?.numberPath ? `${numbering.numberPath} ` : '';
		lines.push(`${'#'.repeat(level)} ${prefix}${sectionTitle(section)}`, '');
		if (previewText(section.contentNote)) lines.push(`**${labels.contentNote}**：${previewText(section.contentNote)}`, '');
		if (previewIds(section.keyPaperIds).length) lines.push(`**${labels.keyRefs}**${cites(section.keyPaperIds)}`, '');
	}
	lines.push(`## ${labels.bibliography}`, '');
	if (!ordered.length) lines.push(labels.pending, '');
	else for (const id of ordered) lines.push(previewBibliographyEntry(papersById[id], numberOf(id), labels), '');
	if (additionalOrdered.length) {
		lines.push(`## ${labels.additionalReading}`, '');
		for (const id of additionalOrdered) lines.push(previewBibliographyEntry(papersById[id], numberOf(id), labels), '');
	}
	return lines.join('\n').trim();
}

/** 方向调研报告预览 Markdown（只读投影）。 */
export function directionReportMarkdown(report, workPackageTitle = '', papersById = {}) {
	if (!report) return '';
	const lines = [`# ${previewText(workPackageTitle) || '方向调研报告'}`, ''];
	const status = report.status === 'submitted' ? '已提交' : '草稿';
	lines.push(`*${status}* · 有效文献 ${previewIds(report.paperIds).length} 篇`, '');
	if (previewText(report.summary)) lines.push('## 综合总结', '', previewText(report.summary), '');
	if (previewText(report.advances)) lines.push('## 研究进展', '', previewText(report.advances), '');
	const themes = (Array.isArray(report.themes) ? report.themes : []).map(previewText).filter(Boolean);
	if (themes.length) lines.push('## 主题分类', '', ...themes.map(theme => `- ${theme}`), '');
	const keyPapers = Array.isArray(report.keyPapers) ? report.keyPapers : [];
	if (keyPapers.length) {
		lines.push('## 关键文献与用途', '');
		for (const kp of keyPapers) {
			const paper = papersById[String(kp?.paperId ?? '').trim()];
			const title = previewText(paper?.title) || previewText(kp?.paperId) || '待补充';
			lines.push(`- **${title}**${previewText(kp?.purpose) ? `：${previewText(kp.purpose)}` : ''}`);
		}
		lines.push('');
	}
	const comparison = Array.isArray(report.comparison) ? report.comparison : [];
	if (comparison.length) {
		lines.push('## 同类综述比较', '');
		for (const item of comparison) lines.push(`- ${typeof item === 'string' ? item : previewText(item?.summary) || previewText(item?.title) || JSON.stringify(item)}`);
		lines.push('');
	}
	const suggestions = (Array.isArray(report.sectionSuggestions) ? report.sectionSuggestions : []).map(item => typeof item === 'string' ? item : previewText(item?.title) || previewText(item?.suggestion)).filter(Boolean);
	if (suggestions.length) lines.push('## 章节建议', '', ...suggestions.map(item => `- ${item}`), '');
	const supplements = (Array.isArray(report.supplementQuestions) ? report.supplementQuestions : []).map(item => typeof item === 'string' ? item : previewText(item?.question) || previewText(item?.query)).filter(Boolean);
	if (supplements.length) lines.push('## 需补检问题', '', ...supplements.map(item => `- ${item}`), '');
	return lines.join('\n').trim();
}

export const REVIEW_VIEWS = Object.freeze([
	{ id: 'outline', label: '综述大纲' },
	{ id: 'body', label: '分部分正文' },
	{ id: 'papers', label: '待获取文献' }
]);

export function reviewView(value) {
	return REVIEW_VIEWS.some(row => row.id === value) ? value : 'outline';
}

export function activeSectionRevisions(revisions) {
	const result = new Map();
	const ordered = [...revisions].sort((a, b) =>
		String(b.createdAt).localeCompare(String(a.createdAt)) || String(b.id).localeCompare(String(a.id)));
	for (const row of ordered) {
		if (row.sectionId && !result.has(row.sectionId)) result.set(row.sectionId, row);
	}
	return result;
}

function detailText(value) {
	return typeof value === 'string' ? value.trim() : '';
}

function detailList(value) {
	return (Array.isArray(value) ? value : []).map(detailText).filter(Boolean);
}

export function requirementRows(req = {}) {
	const range = req.timeRange ?? {};
	const language = req.languagePlan ?? {};
	return [
		["研究主题", req.topic], ["写作目的与目标读者", req.purpose],
		["起始年份", range.from ?? "不限"], ["截止年份", range.to ?? "不限"],
		["纳入范围", req.inclusion], ["排除范围", req.exclusion], ["对比维度", req.comparisonDimensions],
		["起草语言", language.draft], ["定稿语言", language.final], ["投稿语言", language.submission],
		["参考字数", req.targetLength?.value === 6000 && !req.targetLength?.explicit ? "不限" : formatLength(req.targetLength) || "不限"],
		["引用格式", CITATION_FORMAT_OPTIONS.find(row => row.value === req.citationFormat)?.label ?? req.citationFormat],
		["写作语域", ({ general: "通用", journal: "期刊", thesis: "学位论文" })[req.styleRegister] ?? req.styleRegister],
		["目标期刊", req.targetJournal], ["其他要求", req.notes]
	].map(([label, value]) => [label, (Array.isArray(value) ? value.join("；") : String(value ?? "")) || "未填写"]);
}

function formatLength(targetLength) {
	if (typeof targetLength === 'number') return String(targetLength);
	const value = targetLength?.value;
	if (value == null || value === '') return '';
	const unit = LENGTH_UNIT_LABELS[targetLength.unit] ?? targetLength.unit;
	return unit ? `${value} ${unit}` : String(value);
}

/** 章节树 → 只读 Markdown 架构文档；仅呈现已存在的字段，深度映射标题层级（封顶 6）。 */
export function outlineMarkdown(sections) {
	const lines = [];
	const walk = (nodes, depth) => {
		for (const node of Array.isArray(nodes) ? nodes : []) {
			lines.push(`${'#'.repeat(Math.min(depth + 1, 6))} ${detailText(node.title) || '未命名部分'}`);
			if (node.organizationNote) lines.push('', detailText(node.organizationNote));
			const goal = detailText(node.goal);
			if (goal) lines.push('', `**目标**：${goal}`);
			const questions = (Array.isArray(node.questions) ? node.questions : [])
				.map(question => typeof question === 'string' ? question.trim() : detailText(question?.text)).filter(Boolean);
			if (questions.length) lines.push('', '**研究问题**：', ...questions.map(question => `- ${question}`));
			const scope = detailText(node.scope);
			if (scope) lines.push('', `**范围**：${scope}`);
			const dimensions = detailList(node.comparisonDimensions);
			if (dimensions.length) lines.push('', `**比较维度**：${dimensions.join('、')}`);
			const length = formatLength(node.targetLength);
			if (length) lines.push('', `**目标篇幅**：${length}`);
			const topics = detailList(node.searchTopics);
			if (topics.length) lines.push('', `**检索主题**：${topics.join('、')}`);
			lines.push('');
			if (Array.isArray(node.children) && node.children.length) walk(node.children, depth + 1);
		}
	};
	walk(sections, 0);
	return lines.join('\n').trim();
}

export function reviewConversationPrompt(reviewId, stage = 'proposal') {
	if (stage === 'fulltext') return fulltextConversationPrompt(reviewId);
	return [
		`请接手当前综述任务 ${reviewId}：先调用 lab_review_get 读取并沿用该任务。本任务处于第一阶段「综述申请书」——只读题录与摘要、无需上传全文 PDF，目标是产出一份可编辑、可导出的综述申请书 DOCX。`,
		'需求澄清、范围调整与执行沟通都在当前科研助手对话中由你主动推进。先询问尚不明确的主题、用途、目标读者与研究边界，逐步明确需求，已明确的信息直接沿用；不默认限定学科。',
		'需求清楚后，用 lab_review_update_requirements 保存需求、lab_review_rename 更新标题。若用户要借鉴范文的章节组织方式，先 lab_review_list_skeletons 查看模板管理中已保存的骨架，经用户选定后用 lab_review_set_skeleton 冻结版本快照（只作规划输入，不限制版式）；再结合当前需求、骨架 organizationNote 与既有大纲提出草案，逐章确认后再把用户修改后的 organizationNote 用 lab_review_update_outline 写入，预览/取消不改任务、不启动检索。随后用 lab_review_update_outline 提交初步章节大纲，再用 lab_review_plan_work_packages 按研究方向分派工作包（taskType=direction 方向调研，必要时 comparison 同类综述对比），用户确认后 lab_review_start 启动并行方向调研。',
		'面板任务按章检索，每包用 lab_review_submit_work_package 一次提交 outputRefs.screening 和 gap，申请书汇总阶段再综合分析各方向。仅非面板旧流程由方向子智能体实际检索、真正阅读题录与摘要后按相关度筛选有效文献（included/priority），形成方向调研报告：lab_review_save_direction_report 保存草稿（检索式、有效文献、主题分类、综合总结、进展、关键文献用途、章节建议、需补检问题），再 lab_review_submit_direction_report 提交（须有综合总结），最后 lab_review_submit_work_package status=succeeded。申请阶段绝不设 waiting_material、绝不写正文。',
		'所有方向报告提交后，用 lab_review_synthesize_proposal 跨方向综合：生成选题论证（为何重要/更广泛意义/目标读者/已有综述与差异化）、详细大纲与统一书目。不变量（写入时强制）：书目必须等于各章关键文献并集（I1），章节关键文献只认池内 included/priority（I3），未被正文引用的有效文献放 additionalReadingPaperIds 延伸阅读——绝不暗中追加。综合发现缺口时自动派发定向补检工作包（受全局轮次/墙钟/失败包预算约束），报告齐备后自动再综合；仅预算触顶才带缺口定稿并把缺口写入完成摘要。自动派发异常回退 supplement_pending 时，才用 lab_review_resume（withSupplements=true 重试 / false 带缺口定稿）。',
		'停止规则：连续≥2 个工作包超时或墙钟/轮次/失败包预算触顶时，停止补检、带缺口定稿并如实向用户说明缺口；同一保存反复 revision 冲突≥3 次时暂停并告知用户。检索式必须英文学术术语（中文式会被系统拒绝）；工作包须聚焦单一问题/手段（scope 关键词>12 或手段族>3 会被拒绝，请拆分）。',
		'申请书语言/作者/投稿日期/内容编辑用 lab_review_save_proposal（部分字段编辑、绝不触发重检索）；版式需求放结构化字段 proposalTemplate（十进制标题层级/每章字数窗与必备要素/引文上标/参考文献样式/禁用语），不要写进 notes。交付前先 lab_review_validate_proposal 校验（I1/I2/I3 与版式契约违例清单），ok=false 按违例修正后再 lab_review_export_proposal 导出（只重导出、不重检索，随导出落 proposal-contract.json）。读取用 lab_review_get_proposal，方向报告用 lab_review_list_direction_reports/get_direction_report。缺字段标“待补充”、缺作者信息标“待填写”，绝不捏造文献，不执行投稿或外部发送；用户按自己模板改好的 DOCX 可用 lab_review_attach_proposal_docx 挂载。申请书完成即第一阶段结束，全文写作尚未开始；用户上传 PDF 不会自动进入第二阶段。'
	].join('\n\n');
}

function fulltextConversationPrompt(reviewId) {
	return [
		`请接手当前综述任务 ${reviewId}：先调用 lab_review_get 读取并沿用该任务。本任务处于第二阶段「全文写作」。`,
		'需求澄清、范围调整、写作反馈与执行沟通都在当前科研助手对话中由你主动推进。先询问尚不明确的主题、用途与研究边界，逐步明确需求，已明确的信息直接沿用。',
		'需求清楚后，用 lab_review_update_requirements 保存需求、lab_review_rename 更新标题。若使用综述骨架参考，先 lab_review_list_skeletons 查看已保存版本，经用户选定后 lab_review_set_skeleton 冻结快照；草案阶段展示“范文怎么组织 / 本课题怎么写”，用户逐章确认后再用 lab_review_update_outline 写入 organizationNote，不照搬范文、不接入版式。随后用 lab_review_update_outline 提交章节大纲，用 lab_review_plan_work_packages 划分研究部分并用 lab_review_start 委派子智能体；每个章节模块用 lab_review_set_section_folder 创建专属精读文件夹。',
		'用户在检索面板按标题和摘要筛选，把确需阅读的文献设为 included 或 priority、加入对应文件夹并提交获取理由与章节用途，再下载上传全文；子智能体据此阅读并撰写本模块正文。页面展示大纲、已提交的分部分正文与待人工获取的文献。',
		'你负责跨章节协调与全文整合，另起统筹子智能体撰写引言/摘要/结论，同一论文跨章节复用同一全局引用编号。结构化成果通过 lab_review_* 工具保存，使界面随进展更新；正文按章节存为 git 跟踪的 md，每次保存提交一次、保存即生效。',
		'写作风格遵循共享指南：把证据综合成连贯叙事（主题句、叙事弧、主动语态、跨文献比较），正文只留干净引用编号 [n]。语域经 lab_review_update_requirements 的 styleRegister（general/journal/thesis）、targetJournal、voice 设定；章节写完后先 lab_review_evaluate_style 评估、再按需 lab_review_revise_section_style 修订，风格修订只改 prose 且引用编号集合不变。'
	].join('\n\n');
}
