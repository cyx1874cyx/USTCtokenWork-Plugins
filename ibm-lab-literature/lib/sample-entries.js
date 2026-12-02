import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { paperSourceBundleSchema, readingReportSchema } from "dsh-lab-agent/task-models";
import { mutateSearchTaskStore } from "./search-tasks-core.js";
import {
	createReviewPaper,
	createReviewRevision,
	createReviewSection,
	createReviewTask,
} from "./review/contracts.js";
import { atomicWrite } from "./tasks/shared.js";

export const DEFAULT_PROJECT_MARKER = ".default-project-seeded";
export const LITERATURE_SAMPLES_MARKER = ".literature-samples-seeded";

function resolveDefaultProjectId(core) {
	if (typeof core?.defaultProjectId === "string" && core.defaultProjectId) {
		return core.defaultProjectId;
	}
	if (core?.projectsRoot) {
		const markerPath = join(core.projectsRoot, DEFAULT_PROJECT_MARKER);
		if (existsSync(markerPath)) {
			try {
				const parsed = JSON.parse(readFileSync(markerPath, "utf8"));
				if (typeof parsed?.projectId === "string" && parsed.projectId) return parsed.projectId;
			} catch { /* ignore malformed marker */ }
		}
	}
	return null;
}

function createSampleIds() {
	const suffix = randomUUID().slice(0, 12);
	return Object.freeze({
		bundleId: `bundle-sample-${suffix}`,
		reportId: `report-sample-${suffix}`,
		searchTaskId: `search-sample-${suffix}`,
		reviewId: `rev-sample-${suffix}`,
	});
}

const SAMPLE_READING_SUMMARY_ZH = [
	"本条目为「精读文献」工作流程范例（可随时右键删除）。",
	"1. 导入文献：点击右上角「+ 上传文献」导入本地 PDF/DOCX 或粘贴 DOI、出版商/公众号链接；也可直接把 PDF/DOCX 拖入列表，或点击「上传 RIS」批量导入题录。",
	"2. 分组与补全正文：点击「+」新建主题分组并拖拽归类；若条目尚无正文 PDF 或补充材料（SI），可在右侧点击「上传」或「从网页获取」通过浏览器扩展捕获。",
	"3. 翻译与双栏阅读：获取正文后点击「开始翻译」进行全文中文翻译，点击「开始阅读」进入阅读器，支持双栏对照、同步滚动、框选截图提问与页边批注。",
	"4. 一键产出：在「模板管理」选定精读模板与 PPT 模板后，可一键生成精读报告（.docx / .md）与汇报 PPT（.pptx）。",
].join("\n");

const SAMPLE_READING_ABSTRACT_EN =
	"Sample walkthrough entry for the Deep Reading workspace (safe to right-click and delete). Upload local PDF/DOCX files, paste DOIs or publisher links, or import RIS batches; organize entries into folders; capture missing PDFs/SI via the browser extension; run full-text translation and open the dual-pane reader; and generate structured reading reports (.docx/.md) or presentation decks (.pptx) from your selected templates.";

function buildSampleSearchTask(now, searchTaskId) {
	return {
		id: searchTaskId,
		title: "【范例】多轮 AI 文献检索工作流程",
		requirement: [
			"研究对象：示例主题（可新建任务替换为你的真实研究问题）",
			"材料与方法：演示多轮英文检索式构建、多源降级检索与 AI 匹配度评估",
			"必须条件：由科研助手先澄清研究边界，再执行检索并回写中文摘要与推荐级别",
			"排除条件：本条目仅作工作流范例，右键左侧任务可随时删除",
			"时间范围：2021-2026",
			"文献类型：研究论文与综述（示例）",
			"排序偏好：相关性优先，支持按年份与期刊 IF 排序",
		].join("；"),
		query: 'TITLE-ABS-KEY(("literature workflow" OR "systematic search") AND ("AI assistant" OR "screening"))',
		status: "completed",
		createdAt: now,
		updatedAt: now,
		messages: [],
		rounds: [
			{
				id: "round-sample-1",
				index: 1,
				label: "第1轮（范例）",
				query: 'TITLE-ABS-KEY(("literature workflow" OR "systematic search") AND ("AI assistant" OR "screening"))',
				database: "open",
				fetched: 2,
				newCount: 2,
				candidateIds: ["cand-sample-1", "cand-sample-2"],
				createdAt: now,
			},
		],
		candidates: [
			{
				id: "cand-sample-1",
				title: "Example 1/2: Multi-round AI Literature Search and Screening Workflow",
				titleZh: "【范例 1/2】在「检索记录」中发起多轮 AI 检索与筛选",
				journal: "iBM Lab Guide",
				year: 2026,
				authors: ["iBM Lab 检索助手"],
				recommendation: "priority",
				basis: "abstract",
				reasons: [
					"步骤 1：点击左侧「+」新建检索任务并填写研究需求，系统会自动打开科研助手细化条件并生成英文检索式",
					"步骤 2：检索按「WoS → Scopus → 开放库（OpenAlex / Semantic Scholar / CORE / PubMed / Crossref / arXiv）→ 网页搜索」自动降级",
					"步骤 3：点击本条目可在右侧查看中英文摘要，点击右上角「检索策略」可核对各轮检索式",
				],
				summaryZh:
					"在「检索记录」新建任务后，科研助手会先和你确认研究对象、材料方法、时间范围与排除条件，再转成英文检索式执行多源检索并去重，自动回写中文标题、摘要总结、匹配理由与推荐级别。可在顶部「数据库管理」中配置商业库 API Key 或直接使用免费开放库。",
				abstract:
					"Create a new search task with the '+' button to open the research assistant. It refines inclusion/exclusion criteria, builds English queries, executes fallback searches across WoS -> Scopus -> Open libraries -> Web search, and writes back Chinese summaries, match reasons, and priority recommendations.",
				addedToReading: false,
			},
			{
				id: "cand-sample-2",
				title: "Example 2/2: Batch Import Candidates to Deep Reading or Export RIS",
				titleZh: "【范例 2/2】将筛选后的候选文献批量加入「精读文献」或导出 RIS",
				journal: "iBM Lab Guide",
				year: 2026,
				authors: ["iBM Lab 检索助手"],
				recommendation: "support",
				basis: "abstract",
				reasons: [
					"步骤 4：勾选候选文献后，选择目标精读文件夹并点击底部「加入精读」一键归档",
					"步骤 5：也可直接把选中的候选文献拖向左上方「精读文献」标签快速加入精读",
					"步骤 6：点击底部「导出 RIS」可导出标准题录；右键左侧范例任务可随时删除",
				],
				summaryZh:
					"支持按轮次筛选、仅看「优先阅读」以及按相关性 / 年份 / 期刊 IF 排序。勾选目标文献后，可通过底部栏选择精读文件夹批量加入「精读文献」，或直接拖拽至「精读文献」标签页，并支持导出标准 RIS 题录文件。",
				abstract:
					"Filter candidates by round or priority, sort by relevance, year, or impact factor, then select rows to batch-add into any Deep Reading folder, drag them directly onto the Deep Reading tab, or export a standard RIS file.",
				addedToReading: false,
			},
		],
	};
}

const SAMPLE_REVIEW_SECTIONS = Object.freeze([
	{
		id: "sec-sample-1",
		order: 1,
		title: "一、立项澄清与综述骨架规划",
		goal: "演示综述任务创建后的需求澄清、模板选择与章节大纲规划流程。",
		body: [
			"# 一、立项澄清与综述骨架规划",
			"",
			"> 本条目为「文献综述」工作流程范例，返回列表后右键卡片可随时删除。",
			"",
			"## 1. 新建综述与科研助手对话",
			"在「文献综述」列表点击 **「＋ 新建综述」** 后，系统会自动创建综述任务并打开绑定的科研助手对话。助手会先与你确认研究主题、核心问题、时间范围、纳入/排除标准以及语言计划（如中文起草、英文投稿）。",
			"",
			"## 2. 模板与骨架参考",
			"在顶部 **「模板管理」** 中，可以预设：",
			"- **综述申请书模板**：用于生成结构规范的综述立项/申请书文稿（`.docx` / `.md`）。",
			"- **综述骨架参考**：用于约束综述的章节层级与写作逻辑，帮助快速形成可执行大纲。",
		].join("\n"),
	},
	{
		id: "sec-sample-2",
		order: 2,
		title: "二、多方向检索、文献入池与全文证据整理",
		goal: "演示综述如何联动检索记录、精读文件夹与文献池进行证据归集。",
		body: [
			"# 二、多方向检索、文献入池与全文证据整理",
			"",
			"## 1. 自动联动检索记录与精读文件夹",
			"综述规划拆解出各个调研方向后，会自动派生检索任务与对应的精读文件夹；在「检索记录」和「精读文献」中，同一综述关联的条目会自动归组折叠，便于统一管理。",
			"",
			"## 2. 文献池筛选与材料补全",
			"进入工作台后可随时查看本综述的 **文献池** 与 **待获取文献清单**：",
			"- 优先纳入核心文献，剔除无关文献；",
			"- 对缺少正文 PDF 或 SI 的核心文献，可直接上传本地文件或通过浏览器扩展补全；",
			"- 结合全文提取关键论断与证据来源，避免脱离原文编造结论。",
		].join("\n"),
	},
	{
		id: "sec-sample-3",
		order: 3,
		title: "三、分章撰写、修订审阅与成稿导出",
		goal: "演示分章正文预览、版本修订与多格式导出流程。",
		body: [
			"# 三、分章撰写、修订审阅与成稿导出",
			"",
			"## 1. 分章写作与实时预览",
			"确认大纲与证据后，科研助手会按章节逐一撰写正文并保存版本。在工作台左侧切换章节，即可在纸张预览区查看当前章节 Markdown 正文、引用锚点与修订状态。",
			"",
			"## 2. 持续对话修订与导出",
			"如需补充某个视角、调整论证结构或补检新文献，点击右上角 **「科研助手」** 即可在同一综述会话中继续协作。定稿后支持导出 **Markdown**、**Word（.docx）** 以及 **RIS / BibTeX** 参考文献列表。",
		].join("\n"),
	},
]);

/**
 * 为「默认项目空间」一次性预置精读文献、检索记录与文献综述三个范例条目。
 * 写入标记文件后不再重复创建，确保用户删除范例后不会被重新还原。
 */
export async function ensureDefaultProjectLiteratureSamples(tasks) {
	const core = tasks?.ctx?.ibmCore;
	if (!core || typeof core.getProject !== "function") {
		return { seeded: false, reason: "missing-core" };
	}
	const defaultProjectId = resolveDefaultProjectId(core);
	const project = defaultProjectId ? core.getProject(defaultProjectId) : null;
	if (!project) {
		return { seeded: false, reason: "no-default-project" };
	}

	const workspace = await core.ensureProjectWorkspace(defaultProjectId);
	const markerPath = join(workspace.path, LITERATURE_SAMPLES_MARKER);
	if (existsSync(markerPath)) {
		return { seeded: false, reason: "already-seeded" };
	}

	const now = new Date().toISOString();
	const sampleIds = createSampleIds();
	const seeded = { reading: false, search: false, review: false };

	// 1. 精读文献范例
	if (tasks.listReadingReports(defaultProjectId).length === 0) {
		const bundle = paperSourceBundleSchema.parse({
			id: sampleIds.bundleId,
			projectId: defaultProjectId,
			title: "Sample Guide: Deep Reading Workflow in iBM Lab",
			sourceType: "document",
			acquisitionStatus: "ready",
			journal: "iBM Lab Guide",
			year: 2026,
			volume: "1",
			pages: "1-6",
			authors: ["iBM Lab 文献助手"],
			abstract: SAMPLE_READING_ABSTRACT_EN,
			locatorMode: "structure-grounded",
			status: "succeeded",
			createdAt: now,
			updatedAt: now,
		});
		const report = readingReportSchema.parse({
			id: sampleIds.reportId,
			projectId: defaultProjectId,
			bundleId: bundle.id,
			titleZh: "【范例】精读文献工作流程指南（点击查看右侧详情）",
			shortCitation: "iBM Lab Guide 1, 1–6 (2026).",
			summary: SAMPLE_READING_SUMMARY_ZH,
			summaryZh: SAMPLE_READING_SUMMARY_ZH,
			goalSnapshot: { id: "default-research", version: "1" },
			paperCardRequirements: {},
			status: "succeeded",
			createdAt: now,
			updatedAt: now,
		});
		await tasks.table("bundles").put(bundle.id, bundle);
		await tasks.table("reports").put(report.id, report);
		seeded.reading = true;
	}

	// 2. 检索记录范例
	await mutateSearchTaskStore(core, defaultProjectId, (store) => {
		if (store.tasks.length > 0) return;
		const sampleTask = buildSampleSearchTask(now, sampleIds.searchTaskId);
		store.tasks.push(sampleTask);
		store.activeTaskId = sampleTask.id;
		seeded.search = true;
	});

	// 3. 文献综述范例
	const reviewStore = tasks.reviewStore();
	const articleDir = await tasks.reviewArticleDir(defaultProjectId);
	await reviewStore.mutate(defaultProjectId, async (store) => {
		if (Object.keys(store.reviews ?? {}).length > 0) return;

		const review = createReviewTask(defaultProjectId, {
			title: "【范例】文献综述协同写作工作流程",
			rawRequest: "演示文献综述从需求澄清、大纲规划、多方向检索入池到分章写作与导出的完整工作流。",
			stage: "fulltext",
			requirements: {
				topic: "文献综述协同写作工作流示例",
				purpose: "帮助新用户快速了解综述工作台各模块之间的协作方式",
				notes: "本条目为范例，右键综述卡片可随时删除。",
			},
		});
		review.id = sampleIds.reviewId;
		review.phase = "writing";
		review.runStatus = "completed";
		review.createdAt = now;
		review.updatedAt = now;
		store.reviews[review.id] = review;

		const paper = createReviewPaper(defaultProjectId, {
			reviewId: review.id,
			title: "Sample Reference: Evidence-Grounded Review Synthesis Workflow",
			titleZh: "【范例参考文献】基于文献池与证据链的综述协同撰写流程",
			summaryZh: "展示综述文献池中已纳入文献的元数据、摘要总结与章节关联方式。",
			authors: ["iBM Lab 综述助手"],
			journal: "iBM Lab Guide",
			year: 2026,
			abstract: "Demonstrates how screened literature entries are linked into the shared review pool and connected to outline chapters.",
			sources: ["sample"],
		});
		paper.id = "paper-sample-guide";
		paper.createdAt = now;
		paper.updatedAt = now;
		store.papers[paper.id] = paper;

		store.paperLinks["plink-sample-guide"] = {
			id: "plink-sample-guide",
			projectId: defaultProjectId,
			reviewId: review.id,
			paperId: paper.id,
			candidateRefs: [],
			selection: "priority",
			selectionReason: "范例核心文献：用于演示综述文献池与章节引用联动",
			materialRequirement: null,
			priority: 1,
			relevance: "core",
			workPackageIds: [],
			searchLinkIds: [],
			resurfaceSuggestion: null,
			mergeSuggestions: [],
			createdAt: now,
			updatedAt: now,
			revision: 1,
		};

		await mkdir(articleDir, { recursive: true });
		for (const item of SAMPLE_REVIEW_SECTIONS) {
			const section = createReviewSection(review.id, defaultProjectId, {
				order: item.order,
				title: item.title,
				goal: item.goal,
			});
			section.id = item.id;
			section.status = "succeeded";
			section.createdAt = now;
			section.updatedAt = now;
			store.sections[section.id] = section;

			store.sectionPaperLinks[`splink-${item.id}`] = {
				id: `splink-${item.id}`,
				projectId: defaultProjectId,
				reviewId: review.id,
				sectionId: section.id,
				paperId: paper.id,
				role: "core",
				relevanceReason: "范例章节关联文献",
				workPackageIds: [],
				searchLinkIds: [],
				createdAt: now,
				updatedAt: now,
				revision: 1,
			};

			const revision = createReviewRevision(defaultProjectId, {
				reviewId: review.id,
				sectionId: section.id,
				message: `预置范例章节：${item.title}`,
				authorType: "agent",
				blocks: [{ blockId: `blk-${item.id}`, citationRefs: [paper.id] }],
				citationRefs: [paper.id],
				inputVersions: { paperIds: [paper.id], evidenceIds: [] },
			});
			revision.id = `revr-${item.id}`;
			revision.createdAt = now;
			revision.updatedAt = now;
			store.revisions[revision.id] = revision;

			await atomicWrite(join(articleDir, `${section.id}.md`), Buffer.from(item.body, "utf8"));
		}

		reviewStore.appendEvent(store, review.id, "review.created", { sample: true });
		seeded.review = true;
	});

	await writeFile(
		markerPath,
		JSON.stringify({ projectId: defaultProjectId, sampleIds, seeded, seededAt: now }, null, 2),
		"utf8",
	);
	return { seeded: true, details: seeded, sampleIds };
}
