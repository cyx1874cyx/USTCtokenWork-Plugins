import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {compose} from "../lib/review/composition.js";
import {narrativeResponse} from "./narrative-fixtures.mjs";

async function replay(t,respond) {
	const cache=await mkdtemp(join(tmpdir(),"review-single-repair-"));
	t.after(()=>rm(cache,{recursive:true,force:true}));
	const raw={papers:{a:{title:"Alpha"},b:{title:"Beta"}},sections:{a:{id:"a",title:"甲"},b:{id:"b",parentId:"a",title:"乙"}},
		evidence:["a","b"].map(paperId=>({id:paperId,paperId,reviewId:"r",sourceLevel:"fulltext",sourceExcerpt:"source "+paperId}))};
	const rows=Object.values(raw.sections).map(s=>({sectionId:s.id,title:s.title,content:"原稿[@"+s.id+"]",revisionId:"r"+s.id,citationRefs:[{paperId:s.id,evidenceId:s.id}]}));
	const result=await compose({},{id:"r"},raw,rows,{},cache,async(_s,_r,_sys,prompt)=>{
		const data=JSON.parse(prompt.split("\n").at(-1));
		const answer=respond(data);
		if(answer) return answer;
		const phase=narrativeResponse(data);
		if(phase)return phase;
		if(data.round!=null)return {issues:[]};
		if(data.body)return {intro:"引",abstract:"摘",conclusion:"结",issues:[]};
		return {S1:"甲[E1]",S2:"乙[E1]"};
	});
	return {...result,rows};
}
test("a requested cross-section excerpt requires explicit approval and travels to the independent audit",async t=>{
	let approved=false,verified=false;
	const {rows}=await replay(t,d=>{
		if(d.requestedEvidence){
			assert.equal(d.requestedEvidence[0].quote,"source a");
			approved=true;
			return {decisions:[{key:1,approved:true,reason:"直接验证同一终点"}]};
		}
		if(d.round===0) {
			assert.ok(d.sections[1].allowedEvidence.includes(1));
			verified=true;
		}
		assert.ok(!d.repair);
	});
	assert.ok(approved && verified);
	assert.equal(rows[1].citationRefs[0].paperId,"a");
});
test("repeated invalid citations preserve the original section and allow its sibling to finish",async t=>{
	let retries=0;
	const {rows,quality}=await replay(t,d=>{
		if(d.repair){
			assert.deepEqual(d.sections.map(s=>s.key),["S2"]);
			retries++;
			return {S2:"仍越界[E1]"};
		}
		if(d.round===0) assert.deepEqual(d.sections.map(s=>s.key),["S1"]);
	});
	assert.equal(retries,3);
	assert.equal(rows[0].content,"甲[E1]");
	assert.equal(rows[1].content,"原稿[E2]");
	assert.ok(quality.issues.some(s=>s.includes("沿用原稿")));
});
test("contrary results change the thesis before editing and final acceptance, polish protects data",async t=>{
	const corrected="两种方法均有离体数据";
	let checked=false;
	const {rows,quality}=await replay(t,d=>{
		if(d.repair) return {S2:"有 44 个样本[E2]"};
		if(d.counterReview) return {thesis:corrected,reason:"光学结果",counterexamples:[{section:"S2",evidence:2,finding:"存在离体数据"}],issues:[]};
		if(d.manuscript)assert.equal(d.plan.thesis,corrected);
		if(d.polish)return {edits:[
			{key:"S1",before:"甲",after:"对照研究",reason:"表述"},
			{key:"S2",before:"44",after:"45",reason:"错误修改"},
			{key:"S2",before:"[E2]",after:"[E1]",reason:"错引"}]};
		if(d.round===0)assert.equal(d.sections[0].text,"对照研究[E1]");
		if(d.body){assert.equal(d.thesis,corrected);checked=true;}
	});
	assert.ok(checked);
	assert.equal(quality.narrative.thesis,corrected);
	assert.equal(rows[1].content,"有 44 个样本[E2]");
	assert.ok(quality.issues.some(s=>s.includes("精修")));
});
