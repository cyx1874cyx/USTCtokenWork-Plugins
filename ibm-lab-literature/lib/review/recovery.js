import { migrateLocalNumbers } from "./citations.js";

const unique = values => [...new Set(values)];
const issue = error => String(error.message).slice(0,150);
const nonempty = s => typeof s==="string" && s.trim().length>0;

// Never infer a supporting passage from a title or silently substitute another
// source. Preserve stable paper anchors when no exact evidence binding survives.
function originalText(row, cards, pool) {
	const refs=row.citationRefs;
	const byPaper=new Map();
	for(const ref of refs) {
		if(!ref.evidenceId || !pool.has(ref.paperId)) continue;
		const card=cards.find(c=>c.paperId===ref.paperId && c.evidenceId===ref.evidenceId);
		if(card && !byPaper.has(card.paperId)) byPaper.set(card.paperId,card.key);
	}
	const text=migrateLocalNumbers(row.draft,refs).replace(/^#{1,6}\s+[^\n]+\n+/,"");
	if(/\[E\d+\]/.test(text)) throw Error("原稿含未绑定的证据编号");
	const restored=text.replace(/\[(@[\w.:-]+(?:\s*[,;，；]\s*@[\w.:-]+)*)\]/g,(_,group)=>
		group.split(/\s*[,;，；]\s*/).map(token=>{
			const key=byPaper.get(token.slice(1));
			if(!key) throw Error("原稿引文尚无可核验的全文证据");
			return "[E"+key+"]";
		}).join(""));
	if(restored.includes("[@") || (refs.length && !/\[E\d+\]/.test(restored)) || !restored.trim())
		throw Error("原稿引文需核对");
	return restored;
}

// Accept cross-section requests only for evidence actually shown to the writer.
// The independent reviewer must justify each individual claim against its excerpt.
export async function recoverSection({job,section,row,candidate,offered,allowed,cards,pool,verifyText,keys,rule,changes,issues}) {
	const {key,title}=section;
	const local=new Set(section.allowedEvidence);
	const check=(text,scope)=>{
		verifyText(text,scope);
		if(local.size && !keys(text).length) throw Error("缺少本节引文");
	};
	let reason;
	try { check(candidate,local); return candidate; }
	catch(error) { reason=issue(error); }
	const requested=unique(keys(typeof candidate==="string" ? candidate : "")).filter(k=>!local.has(k));
	if(requested.length && requested.every(k=>offered.has(k))) {
		try {
			check(candidate,offered);
			const verdict=await job("跨节引文复核 · "+title,
				"逐项审查新增引文，核实原文能否直接支持对应句子、是否回答本节问题。仅主题相似、终点或人群不符、偏题均拒绝。"+
				'返回 {"decisions":[{"key":1,"approved":false,"reason":"判定依据"}]}，每条都要给出理由。',
				{title,text:candidate,requestedEvidence:requested.map(k=>cards[k-1])},v=>{
					if(!Array.isArray(v?.decisions)||v.decisions.length!==requested.length ||
						requested.some(k=>!v.decisions.some(d=>d?.key===k && typeof d.approved==="boolean" && nonempty(d.reason))))
						throw Error("逐条审查所有新增引文");
				});
			reason=verdict.decisions.map(d=>"E"+d.key+" "+d.reason).join("；");
			if(verdict.decisions.every(d=>d.approved)) {
				for(const k of requested) allowed.add(k);
				changes.push({reason:title+" · 跨节引文复核通过",before:"",after:reason,applied:true});
				return candidate;
			}
		} catch(error) {
			if(error.providerFailure || error.code) throw error;
			reason=issue(error);
		}
	}
	try {
		const result=await job("单节返修 · "+title,
			"只修订指定小节。若有 candidate，保留其中有效论证，仅纠正引用和不受支持的主张。先回答标题，再组织证据。删除不相关论述，事实不足时收窄结论。仅使用本节提供的编号，保留直接支持论述的引文。"+rule+
			"仅返回一个键 "+key+"，值为完整正文字符串。",
			{sections:[section],candidate:typeof candidate==="string" ? candidate : undefined,repair:reason,evidence:[...local].map(k=>cards[k-1])},v=>check(v?.[key],local));
		changes.push({reason:title+" · 单节返修",before:reason,after:"引文已通过范围检查",applied:true});
		return result[key];
	} catch(error) {
		if(error.providerFailure || error.code || error.permanent) throw error;
		row.frozen=true;
		try {
			const text=originalText({...row,draft:section.draft},cards,pool);
			issues.push(title+" · 单节返修未通过，沿用原稿，需人工复核。"+issue(error));
			return text;
		} catch(bindingError) {
			issues.push(title+" · "+issue(bindingError)+"，原稿保留在分章原稿中，待人工复核");
			return "【本节待人工核对引文，原文见分章原稿】";
		}
	}
}
