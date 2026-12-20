import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { compose } from "../lib/review/composition.js";
import { coveragePlan, evaluateCoverage } from "../lib/review/editorial-coverage.js";
import { rewriteBodyCitations } from "../lib/review/citations.js";
import { renumberFiguresAndTables } from "../lib/review/figures.js";

test("full text gate counts distinct eligible papers, records losses and accepts explained exclusions",()=>{
	const inputs=[{sectionId:"s",citationRefs:[{paperId:"a"},{paperId:"lost"}]}];
	const raw={sections:{},paperLinks:[{reviewId:"r",paperId:"x",selection:"excluded"},{reviewId:"r",paperId:"b",selection:"priority"}],
		sectionPaperLinks:[{reviewId:"r",paperId:"b",sectionId:"s"}]};
	const plan=coveragePlan(raw,"r",["a","b","b","x"].map(paperId=>({paperId})),inputs,[{part:inputs}]);
	assert.deepEqual([...plan.assignments[0]],["a","b"]);
	const gate=evaluateCoverage(plan,new Set(["a","x"]),new Map());
	assert.deepEqual(gate.dropped,["lost"]);
	assert.deepEqual(gate.missing,["b","lost"]);
	assert.equal(gate.read.total,2);
	assert.equal(gate.priority.passed,false);
	assert.equal(gate.issues.length,3);
	assert.deepEqual(evaluateCoverage(plan,new Set(["a","b"]),new Map([["lost","撤稿"]])).issues,[]);
});

test("repair reuses uncited full texts and verifies the corrected comparison",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"review-repair-"));
	t.after(()=>rm(dir,{recursive:true,force:true}));
	const raw={sections:{s:{id:"s",title:"topic"}},papers:{a:{title:"first"},b:{title:"second"}},
		paperLinks:[{reviewId:"r",paperId:"b",selection:"priority"}],
		sectionPaperLinks:[{reviewId:"r",paperId:"b",sectionId:"s"}],
		evidence:["a","b"].map((paperId,i)=>({id:"ev"+i,paperId,reviewId:"r",sourceLevel:"fulltext",sourceExcerpt:"quote"}))};
	const review={id:"r",title:"test",requirements:{targetLength:20,comparisonDimensions:["成分"]}};
	const drafts=[{sectionId:"s",title:"topic",revisionId:"rev",content:"原稿",citationRefs:[{paperId:"a"}]}];
	let checks=0;
	const run=async(_s,_r,_sys,prompt)=>{
		const d=JSON.parse(prompt.split("\n").at(-1));
		if(d.chapters)return {chapters:["a"],tableChapter:1};
		if(d.body)return {intro:"引",abstract:"摘",conclusion:"结",issues:[]};
		if(d.comparison && d.issues)return {routes:["超声"],rows:[["成分未报告[E1]"]]};
		if(d.comparison) {
			checks++;
			return {issues:d.comparison.rows[0][0].includes("预后")?["不应混用终点"]:[]};
		}
		if(d.dimensions)return {routes:["超声"],rows:[["预后[E1]"]]};
		if(d.round===0) {
			assert.deepEqual(d.omitted,[2]);
			return {issues:["补写"],fixes:{S1:"第一项证据说明结局[E1]，另一项是体外验证[E2]"}};
		}
		if(d.round===1)return {issues:[]};
		return {S1:"只有一个来源[E1]"};
	};
	const {quality}=await compose({},review,raw,drafts,{},dir,run);
	assert.equal(checks,2);
	assert.equal(quality.utilization.read.cited,2);
	assert.deepEqual(quality.issues,[]);
	assert.match(drafts[0].content,/成分未报告/);
	assert.doesNotMatch(drafts[0].content,/预后/);
});

test("repeat citations collapse locally and figures retain their local anchors",()=>{
	assert.equal(rewriteBodyCitations("甲[@p][@q][@p]乙[@p][@p]",{paperToGlobalNumber:new Map([["p",1],["q",2]])}),"甲[1][2]乙[1]");
	const sections=["s1","s2"].map(sectionId=>({sectionId,content:"Figure {fig-5-1}\n```figure-slot\nid: fig-5-1\nkind: original_schematic\ncaption: Figure 5. text\ntitle: title\ndesignNotes: notes\n```"}));
	const result=renumberFiguresAndTables(sections);
	assert.equal(new Set(result.figureSlots.map(s=>s.id)).size,2);
	assert.match(result.sections[0].content,/^Figure 1\n/);
	assert.match(result.sections[1].content,/^Figure 2\n/);
	assert.match(result.sections[1].content,/caption: Figure 2\. text/);
});

test("two failed repairs preserve the last supported text and prevent acceptance",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"review-gate-"));
	t.after(()=>rm(dir,{recursive:true,force:true}));
	const raw={sections:{s:{id:"s",title:"topic"}},papers:{a:{title:"first"},b:{title:"second"}},
		evidence:["a","b"].map((paperId,i)=>({id:"ev"+i,paperId,reviewId:"r",sourceLevel:"fulltext",sourceExcerpt:"quote"}))};
	const drafts=[{sectionId:"s",title:"topic",revisionId:"rev",content:"旧",citationRefs:[{paperId:"a"},{paperId:"b"}]}];
	const rounds=[];
	const {quality}=await compose({},{id:"r",requirements:{targetLength:20}},raw,drafts,{},dir,async(_s,_r,_sys,prompt)=>{
		const d=JSON.parse(prompt.split("\n").at(-1));
		if(d.chapters)return {chapters:["a"]};
		if(d.body)return {intro:"引",abstract:"摘",conclusion:"结",issues:[]};
		if(d.round!=null) {
			rounds.push(d.round);
			return {issues:[],fixes:d.round<2?{S1:"未经说明删除[E2]"}:{}};
		}
		return {S1:"原有证据[E1]"};
	});
	assert.deepEqual(rounds,[0,1,2]);
	assert.equal(drafts[0].content,"原有证据[E1]");
	assert.deepEqual(quality.utilization.dropped,["b"]);
	assert.ok(quality.issues.some(x=>x.includes("引文保护")));
});
