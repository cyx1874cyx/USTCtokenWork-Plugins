export function narrativeResponse(d) {
	if(d.chapters) return {
		question:"核心问题",thesis:"待核查判断",tableChapter:1,
		chapters:d.chapters.map(c=>({question:c.title,claim:"判断",bridge:"下一问题",owns:"独有材料"}))
	};
	if(d.chapterDraft) return Object.fromEntries(d.chapterDraft.map(s=>[s.key,{claim:s.title,support:"依据",link:"递进"}]));
	if(d.counterReview) return {thesis:d.initialThesis,reason:"保留",counterexamples:[],issues:[]};
	if(d.polish) return {edits:[]};
	if(d.requestedEvidence) return {decisions:d.requestedEvidence.map(c=>({key:c.key,approved:false,reason:"偏题"}))};
	if(d.manuscript) return {directives:[],issues:[]};
	if(d.unused) return {notes:d.unused.map(([key])=>({key,reason:"需复核",review:true}))};
}
