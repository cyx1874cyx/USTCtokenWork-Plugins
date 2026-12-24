const bytes = value => Buffer.byteLength(JSON.stringify(value));
const markers = text => text.match(/\[E\d+\]/g) ?? [];

// A citation is one unit even when it straddles the UTF-8 byte limit.
function splitPassages(text) {
	if (Buffer.byteLength(text) <= 120000) return [text];
	const parts = [];
	let start = 0, size = 0;
	for (const {0: unit, index} of text.matchAll(/\[E\d+\]|./gsu)) {
		const length = Buffer.byteLength(unit);
		if (length > 120000) throw Error("单个引文标记超出分段预算");
		if (size + length > 120000) {
			parts.push(text.slice(start, index));
			start = index;
			size = 0;
		}
		size += length;
	}
	parts.push(text.slice(start));
	return parts;
}

/** 按 UTF-8 字节上限安全截断，避免把 [E数字] 或多字节字符从中间切断。 */
function clipUtf8Safe(text, maxBytes) {
	if (Buffer.byteLength(text) <= maxBytes) return text;
	let out = "";
	let size = 0;
	for (const { 0: unit } of text.matchAll(/\[E\d+\]|./gsu)) {
		const len = Buffer.byteLength(unit);
		if (size + len > maxBytes) break;
		out += unit;
		size += len;
	}
	return out.trimEnd();
}

/** 兜底压缩单段原文，确保绝不伪造引文且总字节 <= 3000。 */
function fallbackCondensePassage(p, candidateNote) {
	const sourceRefs = [...new Set(markers(p.text))];
	const refSet = new Set(sourceRefs);
	const raw = typeof candidateNote?.text === "string" && candidateNote.text.trim()
		&& !markers(candidateNote.text).some(k => !refSet.has(k))
		? candidateNote.text.trim()
		: p.text.trim();
	let condensed = clipUtf8Safe(raw, 2800);
	if (sourceRefs.length && !markers(condensed).length) {
		const suffix = " " + sourceRefs.slice(0, 6).join("");
		condensed = clipUtf8Safe(condensed, Math.max(200, 2900 - Buffer.byteLength(suffix))) + suffix;
	}
	return condensed || clipUtf8Safe(p.text.trim(), 2800) || "（本节略）";
}

// Keep the stored manuscript untouched. Only build an auxiliary index if the
// complete serialized request (including its instructions) cannot fit.
export async function fitManuscript(job, task, rows, payload) {
	if (!job.fits || job.fits(task,payload(rows))) return rows;
	const parts=rows.flatMap(({key,title,text})=>splitPassages(text).map((chunk,i)=>({
		key, title, part:i+1, text:chunk
	})));
	const batches=[];
	for(const part of parts) {
		let group=batches.at(-1);
		if(!group || bytes([...group,part])>280000) {
			group=[];
			batches.push(group);
		}
		group.push(part);
	}
	const indexed=new Map(rows.map(row=>[row.key,[]]));
	for(const [i,passages] of batches.entries()) {
		let lastParsed = null;
		let notes = null;
		try {
			const result=await job("长文分段核读 · "+(i+1)+"/"+batches.length,
				"通读每段，逐一提取作者判断、代表数据及单位、人群、参照标准、适用边界、反例、矛盾及重复线索，保留对应的原始 [E编号]。用于跨章对照，不改写底稿。"+
				'按输入顺序返回 {"notes":[{"key":"S1","part":1,"text":"本段要点"}]}。每条摘要不超过 3000 UTF-8 字节。',
				{passages},v=>{
					lastParsed = v;
					if(!Array.isArray(v?.notes)||v.notes.length!==passages.length) throw Error("请逐段提取，不得遗漏");
					for(const [j,p] of passages.entries()) {
						const n=v.notes[j], refs=new Set(markers(p.text));
						if(n?.key!==p.key || n.part!==p.part || typeof n.text!=="string" || !n.text.trim() || bytes(n.text)>3000 ||
							markers(n.text).some(k=>!refs.has(k)) || (refs.size && !markers(n.text).length)) throw Error("核对段号、摘要长度和原文引文");
					}
				});
			notes = result.notes;
		} catch (err) {
			if (err?.name === "AbortError" || err?.code === "ABORT_ERR") throw err;
			// 重试仍未通过严格校验时，逐段安全挽救已生成的合法摘要或确定性截断原文，避免整次统稿在索引阶段中断
			const parsedList = Array.isArray(lastParsed?.notes) ? lastParsed.notes : [];
			const byKeyPart = new Map(parsedList.filter(n => n && typeof n === "object").map(n => [`${n.key}:${n.part}`, n]));
			notes = passages.map((p, j) => ({
				key: p.key,
				part: p.part,
				text: fallbackCondensePassage(p, byKeyPart.get(`${p.key}:${p.part}`) ?? parsedList[j])
			}));
		}
		for(const note of notes) indexed.get(note.key).push(note.text);
	}
	return rows.map(row=>({...row,text:indexed.get(row.key).join("\n"),condensed:true}));
}
