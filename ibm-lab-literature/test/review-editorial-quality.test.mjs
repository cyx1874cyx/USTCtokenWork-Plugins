import { narrativeResponse } from "./narrative-fixtures.mjs";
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
		const phase=narrativeResponse(d);
		if(phase) return phase;
		if(d.body)return {intro:"引",abstract:"摘",conclusion:"结",issues:[]};
		if(d.comparison && d.issues)return {routes:["超声"],rows:[["成分未报告[E1]"]]};
		if(d.comparison) {
			checks++;
			return {issues:d.comparison.rows[0][0].includes("预后")?["不应混用终点"]:[]};
		}
		if(d.dimensions)return {routes:["超声"],rows:[["预后[E1]"]]};
		if(d.round===0) {
			assert.deepEqual(d.sections[0].allowedEvidence,[1,2]);
			assert.equal(d.omitted,undefined);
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
		const phase=narrativeResponse(d);
		if(phase) return phase;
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

test("section evidence stays local, global edits precede verification and coverage cannot rewrite", async t=>{
	const dir=await mkdtemp(join(tmpdir(),"review-narrative-"));
	t.after(()=>rm(dir,{recursive:true,force:true}));
	const sections={a:{id:"a",title:"超声"},b:{id:"b",parentId:"a",title:"回撤力"},c:{id:"c",title:"阻抗"},d:{id:"d",title:"讨论"}};
	const raw={sections,papers:{u:{title:"超声研究"},f:{title:"摩擦研究"},z:{title:"阻抗研究"},p:{title:"其他"}},
		paperLinks:[{reviewId:"r",paperId:"p",selection:"priority"}],
		evidence:["u","f","z","p"].map((paperId,i)=>({id:"ev"+i,paperId,reviewId:"r",sourceLevel:"fulltext",sourceExcerpt:"quote"}))};
	const drafts=Object.values(sections).map(({id,title},i)=>({sectionId:id,title,revisionId:id,content:"原稿",citationRefs:[{paperId:["u","f","z","z"][i]}]}));
	let tries=0, edited=false, audited=false, coverage=false;
	const {quality,reports}=await compose({},{id:"r",title:"test",requirements:{}},raw,drafts,{},dir,async(_s,_r,system,prompt)=>{
		const data=JSON.parse(prompt.split("\n").at(-1));
		assert.doesNotMatch(system+prompt,/70%|90%|assignedEvidence|priorityEvidence|350 词/);
		if(data.manuscript){
			assert.deepEqual(data.repeatedPapers,[{title:"阻抗研究",uses:[[3,["S3","S4"]]]}]);
			assert.equal(data.plan.sections,undefined);
			return {directives:[{key:"S4",instruction:"去掉重复样本数"}],issues:[]};
		}
		if(data.chapterText){
			assert.deepEqual(data.chapterText.map(s=>s.key),["S4"]);
			edited=true;
			return {edits:[{key:"S4",reason:"去掉重复样本数",text:"外推仍需验证[E3]"}],issues:[]};
		}
		if(data.unused){
			assert.ok(audited);
			coverage=true;
			return {notes:[{key:4,reason:"问题不同",review:false}]};
		}
		const phase=narrativeResponse(data);
		if(phase)return phase;
		if(data.body)return {intro:"引",abstract:"摘",conclusion:"结",issues:[]};
		if(data.round!=null){
			assert.ok(edited);
			if(data.sections[0].key==="S4"){
				assert.equal(data.sections[0].text,"外推仍需验证[E3]");
				audited=true;
			}
			return {issues:[]};
		}
		if(data.sections[0].key==="S1"){
			assert.deepEqual(data.sections[0].allowedEvidence,[1]);
			return {S1:++tries===1?"摩擦力[E2]":"超声弹性[E1]",S2:"回撤力[E2]"};
		}
		return {[data.sections[0].key]:"134份样本[E3]"};
	});
	assert.equal(tries,2);
	assert.ok(coverage);
	assert.equal(drafts[0].content,"超声弹性[E1]");
	assert.equal(drafts.filter(s=>s.content.includes("134")).length,1);
	assert.equal(quality.utilization.priority.cited,0);
	assert.equal(reports[0].changes[0].reason,"讨论 · 去掉重复样本数");
});

test("a failed coverage assessment leaves the reviewed body available and flagged", async t=>{
	const dir=await mkdtemp(join(tmpdir(),"review-coverage-"));
	t.after(()=>rm(dir,{recursive:true,force:true}));
	const raw={sections:{s:{id:"s",title:"Study"}},papers:{a:{title:"Used"},b:{title:"Other"}},
		evidence:["a","b"].map(paperId=>({id:paperId,paperId,reviewId:"r",sourceLevel:"fulltext",sourceExcerpt:"quote"}))};
	const drafts=[{sectionId:"s",title:"Study",revisionId:"rev",content:"原稿",citationRefs:[{paperId:"a"}]}];
	const {quality}=await compose({},{id:"r"},raw,drafts,{},dir,async(_s,_r,_sys,prompt)=>{
		const data=JSON.parse(prompt.split("\n").at(-1));
		if(data.unused) throw Object.assign(Error("unavailable"),{permanent:true});
		if(data.body)return {intro:"引",abstract:"摘",conclusion:"结",issues:[]};
		if(data.round!=null)return {issues:[]};
		return narrativeResponse(data) ?? {S1:"论证[E1]"};
	});
	assert.equal(drafts[0].content,"论证[E1]");
	assert.deepEqual(quality.utilization.missing,["b"]);
	assert.ok(quality.issues.some(x=>x.includes("取舍未完成")));
});
