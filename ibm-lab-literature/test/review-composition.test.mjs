import { narrativeResponse } from "./narrative-fixtures.mjs";
﻿import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { bindEvidence, checkpoint, compose, sectionBudgets, verifyText, evidenceMatrix } from "../lib/review/composition.js";
import { renumberCitations, assembleFullDocument } from "../lib/review/integrate.js";

async function scratch(t) {
	const dir=await mkdtemp(join(tmpdir(),"review-check-"));
	t.after(()=>rm(dir,{recursive:true,force:true}));
	return dir;
}
test("chapter budgets reserve space for children and reject cyclic outlines",()=>{
	assert.deepEqual(sectionBudgets([{id:"a",targetLength:{value:900,unit:"words"}},{id:"b",targetLength:{value:100,unit:"words"}}],1000),{a:900,b:100});
	const a={id:"a",targetLength:900}, b={id:"b",parentId:"a"};
	assert.deepEqual(sectionBudgets([a,b,{id:"c",targetLength:100}],1000),{a:180,b:720,c:100});
	assert.throws(()=>sectionBudgets([{...a,parentId:"b"},b],1000),/循环/);
});
test("cache only successful validated responses, reuse on restart and invalidate changed inputs",async t=>{
	const dir=await scratch(t);
	let calls=0;
	const run=async()=>++calls;
	const validate=x=>assert.ok(x>=3);
	assert.equal(await checkpoint(dir,"a",run,validate),3);
	assert.equal(await checkpoint(dir,"a",run,validate),3);
	assert.equal(await checkpoint(dir,"b",run,validate),4);
	await assert.rejects(checkpoint(dir,"c",async()=>{throw Error("max-tokens")},validate),/max-tokens/);
	assert.equal(await checkpoint(dir,"c",run,validate),5);
});
test("reject foreign markers, old manuscript numbering and internal workflow text",()=>{
	for(const s of ["数据[E5]","结果[2,3]","缺口已登记","[E1,E2]"]) assert.throws(()=>verifyText(s,new Set([1])));
});
test("fresh audit uses only cited cards, preserves drafts, renders global numbering and resumes failed final pass",async t=>{
	const dir=await scratch(t);
	const review={id:"r",title:"test",requirements:{targetLength:{value:100},comparisonDimensions:["time"]}};
	const raw={sections:{a:{id:"a",title:"a"},b:{id:"b",title:"b"}},papers:{p:{id:"p",title:"one"},q:{id:"q",title:"two"}},
		evidence:["p","q","p"].map((paperId,i)=>({id:"c"+i,reviewId:"r",paperId,sourceLevel:"fulltext",sourceExcerpt:"excerpt",deprecated:i===2}))};
	assert.equal(evidenceMatrix(raw,"r").length,2);
	const drafts=["a","b"].map(sectionId=>({sectionId,title:sectionId,content:"原稿",revisionId:sectionId,citationRefs:[{paperId:"p"},{paperId:"q"}]}));
	const counts={};
	let interrupt=true;
	const run=async(_s,_r,_sys,prompt)=>{
		const d=JSON.parse(prompt.slice(prompt.lastIndexOf("\n")+1));
		const phase=narrativeResponse(d);
		if(phase) return phase;
		if(d.body) {
			if(interrupt)throw Error("max-tokens");
			return {intro:"引言",abstract:"摘要",conclusion:"结论",issues:["范围复核"]};
		}
		if(d.comparison||d.sections?.[0]?.text)return {issues:[]};
		if(d.dimensions)return {routes:["测"],rows:[["短[E1]"]]};
		const key=d.sections[0].key;
		counts[key]=(counts[key]??0)+1;
		return key==="S1"?{S1:"观察[E2]"}:{S2:"其他[E1][E2]"};
	};
	await assert.rejects(compose({},review,raw,structuredClone(drafts),{},dir,run),/max-tokens/);
	interrupt=false;
	const sections=structuredClone(drafts);
	const {frontMatter,quality}=await compose({},review,raw,sections,{},dir,run);
	assert.deepEqual(counts,{S1:1,S2:1});
	assert.ok(quality.issues.includes("范围复核"));
	const a=assembleFullDocument({review,sections,papers:raw.papers,frontMatter,sectionsById:raw.sections});
	assert.match(a.content,/观察\[1\]/);
	assert.match(a.content,/其他\[2\]\[1\]/);
	assert.doesNotMatch(a.content,/\[E\d|本节引用/);
	assert.equal(a.bibliography.length,2);
	assert.equal(drafts[0].content,"原稿");
});

test("legacy 6000 target neither truncates drafts nor rejects longer audited text",async t=>{
	const dir=await scratch(t);
	const review={id:"r",title:"test",requirements:{targetLength:{value:6000}},fulltextConfig:{targetWordCount:6000}};
	const raw={sections:{a:{id:"a",title:"a"}},papers:{p:{id:"p",title:"one"}},evidence:[{id:"e",reviewId:"r",paperId:"p",sourceLevel:"fulltext",sourceExcerpt:"sample"}]};
	const sections=[{revisionId:"rev",sectionId:"a",title:"a",content:"原稿",citationRefs:[{paperId:"p"}]}];
	const run=async(_s,_r,_sys,prompt)=>{
		assert.doesNotMatch(prompt,/6000|仅留一句|每节上限/);
		const data=JSON.parse(prompt.split("\n").at(-1));
		const phase=narrativeResponse(data);
		if(phase) return phase;
		if(data.body)return {intro:"引言",abstract:"摘要",conclusion:"结论",issues:[]};
		if(data.sections[0].text)return {issues:[],fixes:{S1:"修订".repeat(4000)+"[E1]"}};
		return {S1:"观察[E1]"};
	};
	const {quality}=await compose({},review,raw,sections,{},dir,run);
	assert.equal(quality.total,null);
	assert.ok(quality.length>=8000);
	assert.equal(review.requirements.targetLength.value,6000);
});

test("rebinding a completed review preserves the manuscript version",async()=>{
	const {reviewTaskMethods}=await import("../lib/review/tasks.js");
	const row={revision:17,runStatus:"completed",sessionId:"old"};
	const service={requireReview:()=>row,reviewStore:()=>({mutate:(_,fn)=>fn({})})};
	const result=await reviewTaskMethods.reviewBindSession.call(service,{projectId:"p",reviewId:"r",sessionId:"new"});
	assert.equal(result.revision,17);
	assert.equal(row.sessionId,"new");
});
test("comparison grid renders as a real table in both preview and Word",async()=>{
	const {parsePaperBlocks}=await import("../client/src/review/review-paper-parse.js");
	const {serializeDocx}=await import("../lib/review/export.js");
	const {default:JSZip}=await import("jszip");
	const text="介绍\n\n|维度|甲|乙|\n|---|---|---|\n|条件|离体[1]|体外|\n\n结尾";
	const blocks=parsePaperBlocks(text);
	assert.deepEqual(blocks[1].rows,[["条件","离体[1]","体外"]]);
	const zip=await JSZip.loadAsync(await serializeDocx({sections:[{title:"技术",blocks:[{text}]}]}));
	const xml=await zip.file("word/document.xml").async("string");
	assert.match(xml,/<w:tc>[^]*?离体[^]*?\[1\][^]*?<\/w:tc>/);
	assert.match(xml.replace(/<[^>]+>/g,""),/离体\[1\]/);
	assert.doesNotMatch(xml,/\|---/);
	assert.match(xml,/结尾/);
});

test("a permanent provider failure stops retries without caching an invalid response",async t=>{
	const dir=await scratch(t);
	let attempts=0;
	await assert.rejects(checkpoint(dir,"x",async()=>{
		attempts++;
		throw Object.assign(Error("HTTP 403"),{permanent:true,providerFailure:true});
	},()=>{}),/403/);
	assert.equal(attempts,1);
	assert.equal(await checkpoint(dir,"x",async()=>true,()=>{}),true);
});

import { reviewMethods } from "../lib/review/index.js";
import { migrateLocalNumbers } from "../lib/review/citations.js";

test("chapter-local numeric references are rebound before global numbering; ambiguous input fails closed",()=>{
	const rows=["p","q"].map((paperId,i)=>({sectionId:String(i),revisionId:"v"+i,
		blocks:[{blockId:"b",text:"试验[1]"}],citationRefs:[{paperId,evidenceId:"e"+i}]}));
	const result=renumberCitations({sections:rows,papers:{p:{id:"p",identityKey:"p"},q:{id:"q",identityKey:"q"}}});
	assert.deepEqual(result.blocks.map(b=>b.text),["试验[1]","试验[2]"]);
	assert.equal(result.citationRefs.length,2);
	assert.throws(()=>migrateLocalNumbers("[1,2]",[{paperId:"p"}]),/无法一一对应/);
	assert.equal(migrateLocalNumbers("[1-2]",[{paperId:"p"},{paperId:"q"}]),"[@p; @q]");
});

for(const bulk of [false,true]) test("completed reviews can retry failed readers "+(bulk?"in bulk":"individually"),async()=>{
	const review={id:"r",stage:"fulltext",runStatus:"completed",revision:1};
	const error={code:"DEPENDENCY_UNAVAILABLE"};
	const wp={id:"w",unit:"read",reviewId:"r",status:"failed",error,readingGapId:"g"};
	const raw={reviews:{r:review},workPackages:{w:wp},workerRuns:{u:{id:"u",workPackageId:"w",attempt:1,status:"failed",error}}};
	let scheduled=0;
	const service={...reviewMethods,reviewAdapters:()=>({worker:{}}),reviewStore:()=>({mutate:(_,fn)=>fn(raw)}),reviewSchedule:async()=>{scheduled++;}};
	await service.reviewRetryStep({projectId:"p",reviewId:"r",failedReaders:bulk,workPackageId:bulk?undefined:"w"});
	assert.equal(scheduled,1);
	assert.equal(wp.status,"ready");
	assert.equal(review.runStatus,"running");
});

test("figure caption anchors cannot reorder the evidence behind prose citations", () => {
	const row = { sectionId: "s", revisionId: "r" };
	bindEvidence(row, "A[E2] B[E1] A[E2]\n```figure-slot\ncaption: B[@b]\n```", [
		{paperId:"b", evidenceId:"eb"}, {paperId:"a", evidenceId:"ea"}
	]);
	const result = renumberCitations({sections:[row], papers:{a:{id:"a",title:"A"}, b:{id:"b",title:"B"}}});
	assert.deepEqual(result.bibliography.map(x=>x.paperId), ["a","b"]);
	assert.equal(result.blocks[0].text, "A[1] B[2] A[1]\n```figure-slot\ncaption: B[2]\n```");
});

test("unreadable Markdown falls back to abstract provenance", async t => {
	const { reviewEvidenceMethods } = await import("../lib/review/evidence.js");
	const mdPath = join(await scratch(t), "missing.md");
	const papers = { p: { reviewId:"r", abstract:"summary", material:{ mdPath, sourceLevel:"fulltext" } } };
	const service = { ...reviewEvidenceMethods, reviewStore:()=>({snapshot:async()=>({papers})}), requireReview(){} };
	const {items} = await service.reviewReadPaperExcerpts({projectId:"project",reviewId:"r",paperIds:["p"]});
	assert.equal(items[0].excerpt,"summary");
	assert.equal(items[0].sourceLevel,"abstract");
});
