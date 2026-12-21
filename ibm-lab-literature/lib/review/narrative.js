import { fitManuscript } from "./manuscript-budget.js";
// Plan from the author's drafts. Figure design notes stay outside the manuscript.
export const prose = text => text.replace(/^\s*\x60{3}figure-slot[^\n]*\n[\s\S]*?^\s*\x60{3}\s*$/gm,"").trim();
const present = value => typeof value === "string" && value.trim();
const fields = (obj, names) => names.every(k=>present(obj?.[k]));

export async function planNarrative(job, topic, requirements, chapters) {
	const plan = await job("全文论证规划",
		"从读者真正要解决的问题出发，结合分节原稿提出一个可检验、允许修正的中心判断。给出逐章递进的推理过程。明确各章独有贡献、与前后章的联系、哪些结果只在本章详述。不要复述目录或预设证据支持某一结论。若指定比较维度，选择比较表所在章（从1开始）。"+
		'返回 {"question":"核心问题","thesis":"暂定回答及适用边界","chapters":[{"question":"本章要解决的具体问题","claim":"本章判断","bridge":"留给下一章的问题或最终回答","owns":"在此展开、他处不重复的材料"}],"tableChapter":1}。',
		{topic, requirements, chapters:chapters.map(({root,members})=>({title:root.title,
			sections:members.map(s=>[s.key,s.title,prose(s.content).slice(0,450)])}))}, p=>{
			if (!fields(p,["question","thesis"]) || !Array.isArray(p.chapters) || p.chapters.length!==chapters.length ||
				p.chapters.some(c=>!fields(c,["question","claim","bridge","owns"]))) throw Error("请给出中心问题、判断和每章的完整论证规划");
			if (requirements.comparisonDimensions?.length && (!Number.isInteger(p.tableChapter)||!chapters[p.tableChapter-1])) throw Error("缺少比较表所在章号");
		});
	const sections = await Promise.all(chapters.map(({root,members,rows},i)=>job("分章逻辑规划 · "+root.title,
		"通读本章，分析每节的论证任务。判断原稿是否切题，注明相反发现或证据空白，说明上一节留下什么疑问、这一节如何推进结论。规划是待验证的编辑建议，不提供事实依据。"+
		'按每个小节键返回 {"S1":{"claim":"具体判断","support":"需要的论据和反例或不足","link":"上下文关系"}}。',
		{plan,chapter:i+1,chapterDraft:members.map((s,j)=>({key:s.key,title:s.title,goal:rows[j].goal,note:rows[j].organizationNote,draft:prose(s.content)}))},
		v=>{
			if (!v || Object.keys(v).length!==members.length || members.some(s=>!fields(v[s.key],["claim","support","link"])))
				throw Error("逐节填写 claim、support、link，键为 "+members.map(s=>s.key).join(","));
		})));
	return {...plan,sections:Object.assign({},...sections)};
}

// One editor reads across batch boundaries. Allow removal of redundant citations
// only with an explanation, and never transfer sources to another section.
export async function editNarrative(job, plan, keyed, cards, verifyText, keys, chapters) {
	const report={chapter:"全文逻辑统稿",changes:[],checks:[],corrections:[]};
	const sections=keyed.filter(r=>!r.frozen).map(({key,title,content})=>({key,title,text:content}));
	if (!sections.length) return {...report,checks:[{focus:"正文",issues:["无通过验证的正文"]}]};
	const repeated = new Map();
	for(const s of sections) for(const k of new Set(keys(s.text))) {
		if(!repeated.has(k)) repeated.set(k,[]);
		repeated.get(k).push(s.key);
	}
	const papers=new Map();
	for(const [k,ids] of repeated) {
		const {paperId,title}=cards[k-1];
		if(!papers.has(paperId)) papers.set(paperId,{title,uses:[]});
		papers.get(paperId).uses.push([k,ids]);
	}
	const repeatedPapers=[...papers.values()].filter(p=>new Set(p.uses.flatMap(([,ids])=>ids)).size>1);
	// Send the whole manuscript once for diagnosis. Per-section writing plans
	// are only useful when executing a specific chapter's instructions.
	const focus={question:plan.question,thesis:plan.thesis,counterexamples:plan.counterexamples};
	const reviewTask="以独立主编身份审阅全篇。仅列修改清单，不重写正文。以反证修订后的判断为准，指出冲突、跑题、机械过渡和论证缺口。repeatedPapers 按论文归并不同摘录。重复数据指定唯一详述位置，其他小节说明其意义。各条指令写清相关章节的结论及衔接方式，让各章可以独立执行。"+
		'返回 {"directives":[{"key":"S1","instruction":"本节具体修改要求"}],"issues":["仍需人工核对的问题"]}。同一键仅一条，合并多项要求。只指定 manuscript 中的键。';
	const payload=manuscript=>({plan:focus,manuscript,repeatedPapers});
	const manuscript=await fitManuscript(job,reviewTask,sections,payload);
	const valid=new Set(sections.map(s=>s.key));
	const review=await job("全文逻辑审阅 · 制定跨章修改清单",reviewTask,payload(manuscript),v=>{
		if(!Array.isArray(v?.directives)||!Array.isArray(v.issues)) throw Error("缺少修改清单或问题列表");
		const seen=new Set();
		for(const item of v.directives) {
			if(!valid.has(item?.key)||seen.has(item.key)||!present(item.instruction)) throw Error("逐节合并要求，每个有效键只出现一次");
			seen.add(item.key);
		}
	});
	const issues=[...review.issues];
	const tasks=new Map(review.directives.map(d=>[d.key,d.instruction]));
	report.directives=review.directives;
	const rewriteTask="按主编清单执行修改。仅重写 changes 指定的小节，保留原文有效论据、反例及限定，解释跨章分歧，删去重复报数。反证修订后的判断优先于初始计划。禁止新增事实或从其他小节搬用 [E编号]。保留支撑判断的原节引用。"+
		'返回 {"edits":[{"key":"S1","reason":"执行情况与删引依据","text":"修订后整节，不含标题"}],"issues":["未解决问题"]}。每个指定键至多一条。';
	async function rewrite(title,targets,context) {
		const changes=targets.map(s=>({key:s.key,instruction:tasks.get(s.key),argument:plan.sections[s.key]}));
		const data={chapter:title,question:focus.question,thesis:focus.thesis,changes,chapterText:context};
		if(job.fits && !job.fits(rewriteTask,data)) {
			if(targets.length>1) {
				const mid=Math.ceil(targets.length/2);
				for(const half of [targets.slice(0,mid),targets.slice(mid)]) await rewrite(title,half,half);
				return;
			}
			if(context.length>1) return rewrite(title,targets,targets);
			issues.push(targets[0].title+" · 单节超出修改预算，保留原文待复核");
			return;
		}
		const result=await job("分章执行修改 · "+title+" · "+targets[0].key,rewriteTask,data,v=>{
			if(!Array.isArray(v?.edits)||!Array.isArray(v.issues)) throw Error("需返回 edits 和 issues 数组");
		});
		issues.push(...result.issues);
		const remaining=new Set(targets.map(s=>s.key));
		for(const edit of result.edits) {
			const row=keyed.find(r=>r.key===edit?.key);
			try {
				if(!row || !remaining.has(row.key) || !present(edit.reason)) throw Error("无效的修改位置或原因");
				verifyText(edit.text,new Set(keys(row.content)));
				if(keys(row.content).length && !keys(edit.text).length) throw Error("不得移除全节引文");
			} catch(error) {
				issues.push((row?.title ?? "未知小节")+" · 逻辑修订未应用，"+error.message);
				continue;
			}
			remaining.delete(row.key);
			report.changes.push({before:row.content,after:edit.text,reason:row.title+" · "+edit.reason,applied:true});
			row.content=edit.text;
		}
		for(const key of remaining) issues.push(key+" · 未应用主编要求，需复核："+tasks.get(key));
	}
	for(const {root,members} of chapters) {
		const ids=new Set(members.map(s=>s.key));
		const context=sections.filter(s=>ids.has(s.key));
		const targets=context.filter(s=>tasks.has(s.key));
		if(targets.length) await rewrite(root.title,targets,context);
	}
	report.checks.push({focus:"主题、递进与重复",issues});
	return report;
}
