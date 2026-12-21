import { fitManuscript } from "./manuscript-budget.js";
const present = s => typeof s==="string" && !!s.trim();
const note = error => String(error.message).slice(0,150);

export async function challengeThesis(job,plan,rows,keys) {
	const sections=rows.filter(r=>!r.frozen).map(({key,title,content})=>({key,title,text:content}));
	if(!sections.length) return {thesis:"证据待复核，暂无法下结论",reason:"暂无通过校验的小节",counterexamples:[],issues:["缺少有效正文"]};
	const task="作为独立反方审稿人，逐一尝试推翻原中心判断，尤其检查“只有、首次、全部、尚无、唯一、最”等排他性断言。寻找与原判断矛盾的实际研究，区分离体与在体、人群、终点和验证设计。发现反例时必须改写判断，明确适用边界，不能为维护原观点舍弃反例。禁止新增事实或外部引文。"+
		'返回 {"thesis":"可直接用于统稿的修订判断","reason":"保留或修订理由","counterexamples":[{"section":"S1","evidence":1,"finding":"该节中违反原判断的结果及其影响"}],"issues":["剩余争议"]}。evidence 是原小节中 [E数字] 的数字。无反例返回空数组。';
	const payload=counterReview=>({question:plan.question,initialThesis:plan.thesis,counterReview});
	const rowsForReview=await fitManuscript(job,task,sections,payload);
	return job("中心判断反证审查",task,payload(rowsForReview),v=>{
			if(!present(v?.thesis)||!present(v.reason)||!Array.isArray(v.counterexamples)||!Array.isArray(v.issues)) throw Error("反证审查结果不完整");
			if(v.counterexamples.length && v.thesis.trim()===plan.thesis.trim()) throw Error("请根据反例修订判断");
			for(const c of v.counterexamples) {
				const s=sections.find(s=>s.key===c?.section);
				if(!s || !keys(s.text).includes(c.evidence) || !present(c.finding)) throw Error("反例必须对应原节和真实引文编号");
			}
		});
}

// Language edits are local and precede the independent evidence audit. A
// replacement must retain every number, inequality and marker in original order.
const dataTokens=text=>JSON.stringify(text.match(/\[E\d+\]|[<>≤≥±≈−+-]?\s*\d+(?:[.,]\d+)*(?:%|‰)?/g)?.map(x=>x.trim()) ?? []);
export async function polishSections(job,chapter,rows,verifyText,keys) {
	const changes=[],issues=[];
	const copy=rows.filter(r=>!r.frozen).map(r=>({key:r.key,title:r.title,text:r.content}));
	if(!copy.length) return {changes,issues};
	let result;
	try {
		result=await job("学术语言精修 · "+chapter,
			"面向学术期刊精修表达。去除口语化比喻、拟人、刻意设问、写作过程说明和机械的章节预告。让过渡来自研究问题。删减空话，保留科学判断、局限、不确定性及全部数据、单位和引文。只改必要的句段，保持原语言。"+
			'返回 {"edits":[{"key":"S1","before":"可唯一定位的连续原文","after":"改写后的文本，可删除纯过渡句","reason":"修改原因"}]}。每处独立、不重叠，不改数字或引用顺序。无需修改时返回空数组。',
			{polish:copy},v=>{if(!Array.isArray(v?.edits)) throw Error("缺少精修列表");});
	} catch(error) {
		if(error.providerFailure || error.code) throw error;
		issues.push(chapter+" · 精修未完成，保留原文。"+note(error));
		return {changes,issues};
	}
	for(const edit of result.edits) {
		const row=rows.find(r=>r.key===edit?.key && !r.frozen);
		const before=edit?.before,after=edit?.after;
		if(!row || !present(before) || typeof after!=="string" || !present(edit.reason) ||
			row.content.split(before).length!==2 || dataTokens(before)!==dataTokens(after)) {
			issues.push((row?.title ?? chapter)+" · 精修无法定位或改变数值、引文，已跳过");
			continue;
		}
		const updated=row.content.replace(before,()=>after);
		try {
			verifyText(updated,new Set(keys(row.content)));
			if(dataTokens(updated)!==dataTokens(row.content)) throw Error("数值或引用发生变化");
			changes.push({reason:row.title+" · "+edit.reason,before,after,applied:true});
			row.content=updated;
		} catch(error) { issues.push(row.title+" · "+note(error)); }
	}
	return {changes,issues};
}
