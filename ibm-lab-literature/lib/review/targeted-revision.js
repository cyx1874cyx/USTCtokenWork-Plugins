import { fitManuscript } from "./manuscript-budget.js";
import { migrateLocalNumbers } from "./citations.js";
import { serializeFigureSlotBlock, stripFigureSlotBlocks } from "./figures.js";
import { coveragePlan, evaluateCoverage } from "./editorial-coverage.js";

const present = s => typeof s === "string" && s.trim();
const frontKeys = ["intro", "abstract", "conclusion"];
const keys = s => [...s.matchAll(/\[E(\d+)\]/g)].map(m => Number(m[1]));
const tableShape = s => s.split("\n").filter(l => l.trimStart().startsWith("|")).map(l => l.split("|").length).join(",");
const tableSlot = /\x60{3}table-slot[^\n]*\n[\s\S]*?\x60{3}/g;
const plain = s => stripFigureSlotBlocks(s).trim();
const count = s => s.match(/\p{Script=Han}/gu)?.length || s.split(/\s+/).filter(Boolean).length;
export function incompleteBody(text) {
	const body = plain(text).replace(tableSlot,"").replace(/^\s*(?:#{1,6}\s|[|]).*$/gm,"").trim();
	return !body || /本节待人工核对引文|原文见分章原稿|^[【\[]?(?:正文)?待(?:撰写|补写|补充正文|填写)[】\]]?$/.test(body);
}

export function validateSource(source, review, inputs) {
	if (!source?.quality?.narrative || !source.audit?.some(a=>a.chapter==="全文验收") ||
		!frontKeys.every(k=>present(source.frontMatter?.[k]?.text)))
		throw Error("所选版本没有完整统稿与终审记录，无法定向返修");
	const versions = source.inputVersions;
	const draftFreeV2 = source.quality?.pipelineVersion === "v2";
	if (source.reviewId !== review.id || versions?.outlineVersion !== (review.outlineVersion ?? 0) ||
		versions.requirementsVersion !== (review.requirementsVersion ?? 1) ||
		source.blocks.length !== inputs.length || inputs.some((s,i)=>(!draftFreeV2 && !s.revisionId) ||
			(versions.sectionRevisionIds[i] ?? null) !== (s.revisionId ?? null) || source.blocks[i].sectionId !== s.sectionId ||
			source.blocks[i].sectionTitle !== s.title))
		throw Error("需求、大纲或分节版本已改变，不能套用旧稿的终审意见");
}

// A printed number identifies a paper, not a unique excerpt. Restore every
// verified excerpt for that paper in this block before asking for precise edits.
function restore(block, input, cards, raw, review, i) {
	const missing = incompleteBody(block.text);
	const byPaper = new Map();
	for (const ref of block.citationRefs) {
		const card = cards.find(c=>c.evidenceId===ref.evidenceId && c.paperId===(ref.sourcePaperId ?? ref.paperId));
		if (!card) throw Error(input.title+" 的引文证据已变更，请先核对原稿");
		if (!byPaper.has(ref.paperId)) byPaper.set(ref.paperId, new Set());
		byPaper.get(ref.paperId).add(card.key);
	}
	const tables = plain(block.text).match(tableSlot) ?? [];
	let tableIndex=0;
	const text = migrateLocalNumbers(plain(block.text).replace(tableSlot,()=>"{{TABLE_"+(++tableIndex)+"}}"),block.citationRefs)
		.replace(/\[(@[\w.:-]+(?:;\s*@[\w.:-]+)*)\]/g,(_,ids)=>ids.split(/;\s*/).map(id=>{
			const found = byPaper.get(id.slice(1));
			if (!found) throw Error(input.title+" 引文未绑定");
			return [...found].map(k=>"[E"+k+"]").join("");
		}).join(""));
	const allowed = new Set([...byPaper.values()].flatMap(s=>[...s]));
	if (missing) {
		const linked = new Set(input.citationRefs.map(c=>c.paperId));
		for (const l of Object.values(raw.sectionPaperLinks ?? {}))
			if (l.reviewId===review.id && l.sectionId===input.sectionId) linked.add(l.paperId);
		for (const c of cards) if (linked.has(c.paperId)) allowed.add(c.key);
		if (!allowed.size) throw Error(input.title+" 无可核验全文证据，已保留原稿");
	}
	return {key:"S"+(i+1),title:input.title,text,allowed,missing,tables,
		draft:missing ? plain(input.content) : undefined, slots:(input.figureSlots ?? []).map(serializeFigureSlotBlock)};
}

const policy = "只依据提供的全文摘录。核对研究对象、样本、数值、参照和真实终点，区分关联与因果、无验证与性能为零、可行性与有效性。不得从功能预后推断成分判别性能。";
const consistency = "以需求的比较维度为准统一全文和表格，消除跨章矛盾及绝对断言。相同研究数字只在最相关章节详述，其他章节简述推论。删除编辑指令与重复铺垫，保留反例、限定条件、方法差异和主线，不按字数截断。";

function checkIssues(issues, valid) {
	if (!Array.isArray(issues) || issues.some(x=>!valid.has(x?.key) || !present(x.issue))) throw Error("请逐条提供有效章节键与具体问题");
}

export async function reviseManuscript({source,review,raw,inputs,cards,job,verifyText,bindEvidence}) {
	validateSource(source,review,inputs);
	const coverage = coveragePlan(raw,review.id,cards,inputs,[]);
	const eligible = cards.filter(c=>coverage.pool.has(c.paperId));
	const rows = source.blocks.map((block,i)=>restore(block,inputs[i],eligible,raw,review,i));
	const valid = new Set([...rows.map(r=>r.key),...frontKeys]);
	const narrative = source.quality.narrative;
	const context = {title:review.title,purpose:review.requirements?.purpose,question:narrative.question,thesis:narrative.thesis,
		dimensions:review.requirements?.comparisonDimensions};
	const opinions = [...new Set(source.audit.filter(a=>a.chapter==="全文验收").flatMap(a=>a.checks.flatMap(c=>c.issues)))];
	const front = Object.fromEntries(frontKeys.map(k=>[k,source.frontMatter[k].text]));
	const reports = [], reasons = new Map((source.quality.utilization?.omissions ?? []).map(n=>[n.paperId,n.reason]));
	coverage.before = new Set(source.citationRefs.map(c=>c.paperId));
	const whole = async (label,task,extra,check)=>{
		const payload = body=>({...context,front,...extra,body});
		const body = await fitManuscript(job,task,rows.map(({key,title,text})=>({key,title,text})),payload);
		return job(label,task,payload(body),check);
	};
	const plan = await whole("定向返修 · 核对终审意见",consistency+
		"以当前统稿为底稿。逐条核对终审意见，已解决或不采纳的须说明原文依据。补查遗漏的重复、逻辑和证据误读，指定需修的所有节。"+
		'返回 {"decisions":[{"id":1,"targets":["S1"],"reason":"修改要求或保留理由"}],"issues":[{"key":"S2","issue":"额外问题"}]}。每个id恰好一次，保留则targets为空。前言用intro、abstract、conclusion。',
		{opinions:opinions.map((issue,i)=>({id:i+1,issue}))},v=>{
			checkIssues(v.issues,valid);
			if (!Array.isArray(v.decisions) || v.decisions.length!==opinions.length ||
				opinions.some((_,i)=>!v.decisions.some(d=>d?.id===i+1 && present(d.reason) &&
				Array.isArray(d.targets) && d.targets.every(k=>valid.has(k))))) throw Error("请覆盖每一条意见并说明理由");
		});
	const decisions = plan.decisions.map(d=>({...d,issue:opinions[d.id-1]}));
	let pending = [...plan.issues,...decisions.flatMap(d=>d.targets.map(key=>({key,issue:d.issue+" — "+d.reason})))];
	for (const row of rows) {
		if (/(?:性能|准确率|灵敏度|特异度|判别力)(?:接近于?零|为零|为0\b)/.test(row.text))
			pending.push({key:row.key,issue:"核对是否真的测得零值。若研究未验证该终点，明确写无法估计，不可推断为低性能。"});
		if (context.dimensions?.length && /[一二三四五六七八九十\d]+(?:个|项)(?:比较)?维度/.test(row.text))
			pending.push({key:row.key,issue:"与需求统一为"+context.dimensions.length+"个比较维度，细分指标归入相应维度。"});
	}
	for (const row of rows) if (row.missing) pending.push({key:row.key,issue:"用可核验的全文摘录补齐缺失正文。分节原稿仅作线索，不沿用旧引文编号。"});
	const ledger = {chapter:"终审意见处理记录",checks:[],decisions,changes:[]};
	reports.push(ledger);
	let unresolved = [];
	for (let round=1; round<=2; round++) {
		const changes = [], flags = [];
		const targets = rows.filter(row=>pending.some(p=>p.key===row.key));
		const revise = async (row,i) => {
			const {key,title,allowed,draft} = row;
			const evidence = [...allowed].map(k=>cards[k-1]).map(c=>[c.key,c.title,c.quote,c.conditions]);
			const requests = [...new Set(pending.filter(p=>p.key===key).map(p=>p.issue))];
			const before = row.text;
			const retry = row.missing && review.editingError?.includes("补写未通过") ? review.revision : undefined;
			const label = "定向返修 "+round+" · "+(i+1)+"/"+targets.length+" "+title;
			const edit = await job(label,policy+consistency+
				"只修改意见涉及处，保留其余原文。完整返回本节正文，不含标题和图稿说明。原样保留所有 {{TABLE_数字}} 占位和表格结构及事实句引文，每个标记只用[E编号]，精确选择支持该句的摘录。删除引用需解释原因。"+
				'返回 {"text":"完整正文","reason":"逐项说明修改或保留的理由","issues":["仍无法解决的问题，无则空数组"]}。',
				{...context,key,title,before,draft,requests,evidence,round,retry,rejected:row.rejected},v=>{
					verifyText(v.text,allowed);
					if (JSON.stringify(v.text.match(/\{\{TABLE_\d+\}\}/g))!==JSON.stringify(before.match(/\{\{TABLE_\d+\}\}/g))) throw Error("表格占位必须原样保留");
					if (incompleteBody(v.text) || (allowed.size && !keys(v.text).length) || !present(v.reason) ||
						!Array.isArray(v.issues) || !v.issues.every(present) || tableShape(v.text)!==tableShape(before))
						throw Error("需实质正文、有效引文、完整表格、修改理由和遗留问题列表");
				});
			const check = await job("引文语义复核 · "+title,policy+
				"独立对照原文复核修订稿的每项事实、数字、引文和表格。列出未落实要求和不受支持的论断，给出具体修改方法。"+
				'返回 {"issues":["问题，无则空数组"]}。',
				{title,requests,text:edit.text,evidence},v=>{
					if (!Array.isArray(v.issues) || !v.issues.every(present)) throw Error("缺少复核结论");
				});
			const issues = [...edit.issues,...check.issues];
			const applied = !issues.length;
			row.rejected = applied ? undefined : edit.text;
			if (applied) {
				row.text = edit.text.trim();
				for (const k of keys(before)) if (!keys(row.text).includes(k)) reasons.set(cards[k-1].paperId,edit.reason);
			}
			return {key,issues,change:{before,after:edit.text,reason:key+" "+edit.reason,applied}};
		};
		const width = Math.min(4,Math.max(1,Math.floor(review.config?.maxModelConcurrency)||1));
		for (let start=0; start<targets.length; start+=width) {
			const batch = await Promise.allSettled(targets.slice(start,start+width).map((row,i)=>revise(row,start+i)));
			for (const [offset,result] of batch.entries()) {
				if (result.status==="rejected") {
					if (!result.reason?.invalidEditorOutput) throw result.reason;
					const row = targets[start+offset];
					flags.push({key:row.key,issue:"返修输出校验未通过，保留本轮底稿。"+result.reason.message.slice(0,120)});
					continue;
				}
				const {key,issues,change} = result.value;
				flags.push(...issues.map(issue=>({key,issue})));
				changes.push(change);
			}
		}
		reports.push({chapter:"定向返修与证据复核 · 第"+round+"轮",changes,
			checks:[{focus:"语义与引文",issues:flags.map(x=>x.key+" "+x.issue)}]});
		const requests = [...new Set(pending.map(p=>p.issue))].map(issue=>({
			targets:pending.filter(p=>p.issue===issue).map(p=>p.key),issue
		}));
		const final = await whole("定向返修 · 第"+round+"轮全文验收",consistency+
			"核对每条要求是否在当前正文落实。检查所有章节的证据边界和术语、去重效果。根据正文修订引言、摘要、结论，不添数据或引用。遗漏及矛盾逐项按章节列出。"+
			'返回 {"intro":"引言","abstract":"摘要","conclusion":"结论","issues":[{"key":"S1","issue":"仍需修订处"}]}，无问题用空数组。',
			{round,requests},v=>{
				checkIssues(v.issues,valid);
				for (const k of frontKeys) {
					verifyText(v[k],new Set());
					if(incompleteBody(v[k])) throw Error("前言不能含占位语");
				}
			});
		for (const k of frontKeys) front[k]=final[k];
		unresolved = [...flags,...final.issues];
		if (!unresolved.length) break;
		pending = [...unresolved,...pending.filter(p=>flags.some(f=>f.key===p.key))];
	}
	const remaining = rows.filter(r=>incompleteBody(r.text));
	if (remaining.length) throw Error(remaining.map(r=>r.title).join("、")+" 补写未通过核验，已保留原统稿及返修缓存");
	for (const d of decisions) {
		const open = d.targets.some(k=>unresolved.some(x=>x.key===k));
		d.status = open ? "unresolved" : d.targets.length ? "reviewed" : "retained";
		ledger.changes.push({before:d.issue,after:d.reason,reason:d.targets.join("、") || "保留原文",applied:!open});
	}
	rows.forEach((r,i)=>{
		bindEvidence(inputs[i],[r.text.replace(/\{\{TABLE_(\d+)\}\}/g,(_,n)=>r.tables[n-1]),...r.slots].join("\n\n"),cards);
		if (source.quality?.pipelineVersion === "v2" && !inputs[i].revisionId) inputs[i].generatedInCompose = true;
	});
	const cited = new Set(inputs.flatMap(s=>s.citationRefs.map(c=>c.paperId)));
	const utilization = evaluateCoverage(coverage,cited,reasons);
	for(const item of utilization.omissions) item.title=raw.papers[item.paperId]?.title;
	const issues = [...new Set(unresolved.map(x=>x.key+" "+x.issue))];
	for (const d of decisions) if (d.status==="unresolved") issues.push(d.targets.join("、")+" · "+d.issue);
	reports.push({chapter:"全文证据与引用取舍",checks:[{focus:"覆盖率",issues:utilization.issues}]},
		{chapter:"全文验收",checks:[{focus:"定向返修后复验",issues}]});
	const length=count([...rows.map(r=>r.text.replace(/^\s*\|.*$/gm,"")),...Object.values(front)].join("\n"));
	const frontMatter=Object.fromEntries(frontKeys.map(k=>[k,{text:front[k],status:"generated"}]));
	return {frontMatter,reports,quality:{...(source.quality?.pipelineVersion ? {pipelineVersion:source.quality.pipelineVersion} : {}),length,total:source.quality.total,narrative,utilization,issues:[...issues,...utilization.issues]}};
}
