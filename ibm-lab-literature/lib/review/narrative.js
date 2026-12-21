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
export async function editNarrative(job, plan, keyed, cards, verifyText, keys) {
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
	const edits = await job("全文逻辑统稿 · 跨章重写",
		"以独立主编身份从头读到尾。plan.thesis 是反证复核后的结论，优先于原章计划。逐条处理 counterexamples，纠正冲突的章节论断，保留反例及其边界。检查每节是否回答标题，逐章推理是否推进核心问题。合并重复论述，调整段落次序，让相邻段落存在具体的因果、转折、比较或追问关系。repeatedPapers 按论文归并不同摘录，uses 列出证据编号及使用位置。重复引用可以保留，但同一实验的数据只详述一次，其余位置解释对当前问题的意义。删去跑题材料。保留反例、关键条件和证据边界。不要新增事实或移动引文到其他小节。只有原节已有的 [E数字] 可用。"+
		'仅返回有必要修改的小节全文 {"edits":[{"key":"S1","reason":"问题与改动理由，说明删引依据","text":"改后整节，不含标题"}],"issues":["无法据现有正文解决的具体问题"]}。无改动时返回空数组。',
		{plan,manuscript:sections,repeatedPapers},v=>{
			if(!Array.isArray(v?.edits)||!Array.isArray(v.issues)) throw Error("需返回 edits 和 issues 数组");
		});
	const seen=new Set();
	for(const edit of edits.edits) {
		const row=keyed.find(r=>r.key===edit?.key && !r.frozen);
		try {
			if(!row || seen.has(edit.key) || !present(edit.reason)) throw Error("无效的修改位置或原因");
			verifyText(edit.text,new Set(keys(row.content)));
			if(keys(row.content).length && !keys(edit.text).length) throw Error("不得移除全节引文");
			seen.add(edit.key);
		} catch(error) {
			edits.issues.push((row?.title ?? "未知小节")+" · 逻辑修订未应用，"+error.message);
			continue;
		}
		report.changes.push({before:row.content,after:edit.text,reason:row.title+" · "+edit.reason,applied:true});
		row.content=edit.text;
	}
	report.checks.push({focus:"主题、递进与重复",issues:edits.issues});
	return report;
}
