import test from "node:test";
import assert from "node:assert/strict";
import { incompleteBody, reviseManuscript } from "../lib/review/targeted-revision.js";
import { bindEvidence, verifyText } from "../lib/review/composition.js";
import { renumberCitations, reviewIntegrateMethods } from "../lib/review/integrate.js";

function fixture() {
	const review = {id:"r",title:"比较",outlineVersion:1,requirementsVersion:1};
	const cards = [1,2,3].map(key=>({key,evidenceId:"e"+key,paperId:key===3?"p2":"p1",quote:"研究摘录"+key}));
	const inputs = ["甲","乙","丙"].map((title,i)=>({
		sectionId:title,title,revisionId:"v"+i,content:"分节原稿"+i,citationRefs:[cards[i]]
	}));
	const source = {
		id:"base",reviewId:"r",sectionId:null,
		inputVersions:{outlineVersion:1,requirementsVersion:1,sectionRevisionIds:inputs.map(t=>t.revisionId)},
		quality:{narrative:{question:"研究问题",thesis:"判断"}},
		frontMatter:{intro:{text:"引言"},abstract:{text:"摘要"},conclusion:{text:"结论"}},
		audit:[{chapter:"全文验收",checks:[{issues:["S1 需修正终点","S3 已说明"]}]}],
		citationRefs:cards,
		blocks:inputs.map(({sectionId},i)=>({sectionId,sectionTitle:sectionId,
			text:["统稿论断[1]","【本节待人工核对引文，原文见分章原稿】","原样保留[1,2]"][i],
			citationRefs:(i===1?[]:i===0?cards.slice(0,2):cards).map(c=>({...c,number:c.key===3?2:1}))
		}))
	};
	const raw = {papers:{p1:{id:"p1",title:"论文一"},p2:{id:"p2",title:"论文二"}},revisions:{base:source}};
	const calls = [];
	const job = async (label,task,data,check)=>{
		calls.push(data);
		let value;
		if(data.opinions) {
			assert.throws(()=>check({decisions:[],issues:[]}));
			value={decisions:[{id:1,targets:["S1"],reason:"终点不一致"},{id:2,targets:[],reason:"已限定"}],issues:[]};
		} else if(data.before) {
			assert.throws(()=>check({text:"错误[E999]",reason:"错引",issues:[]}));
			assert.throws(()=>check({text:"【本节待人工核对引文，原文见分章原稿】[E1]",reason:"未补",issues:[]}));
			value={text:data.draft?"恢复[E2]":"修正"+data.round+"[E1]",reason:"核对终点",issues:[]};
		} else if(data.evidence) {
			value={issues:data.text==="修正1[E1]"?["仍误判"]:[]};
		} else value={...data.front,issues:[]};
		check(value);
		return value;
	};
	return {source,review,inputs,raw,cards,job,verifyText,bindEvidence,calls};
}

test("targeted revision restores evidence, only reads drafts for gaps and retries rejected claims",async()=>{
	const options=fixture();
	const original=structuredClone(options.source);
	const result=await reviseManuscript(options);
	assert.deepEqual(options.source,original);
	const edits=options.calls.filter(c=>c.before);
	assert.deepEqual(edits.map(c=>c.key),["S1","S2","S1"]);
	assert.equal(edits[0].before,"统稿论断[E1][E2]");
	assert.equal(edits[0].draft,undefined);
	assert.equal(edits[1].draft,"分节原稿1");
	assert.equal(edits[2].rejected,"修正1[E1]");
	assert.deepEqual(result.reports[0].decisions.map(d=>d.status),["reviewed","retained"]);
	assert.equal(result.reports.at(-1).checks[0].issues.length,0);
	const assembled=renumberCitations({sections:options.inputs,papers:options.raw.papers});
	assert.deepEqual(assembled.blocks.map(b=>b.text),["修正2[1]","恢复[1]","原样保留[1][2]"]);
	assert.equal(assembled.citationRefs.length,5);
});

test("stale versions and missing or excluded evidence stop before inference",async()=>{
	for(const change of [
		o=>o.inputs[0].revisionId="new",
		o=>o.review.outlineVersion++,
		o=>o.cards.shift(),
		o=>o.raw.paperLinks=[{reviewId:"r",paperId:"p1",selection:"excluded"}]
	]) {
		const o=fixture();
		change(o);
		await assert.rejects(reviseManuscript(o),/改变|变更/);
		assert.equal(o.calls.length,0);
	}
});

test("twice rejected claims stay unchanged and unresolved feedback survives acceptance",async()=>{
	const o=fixture(),run=o.job;
	o.job=(label,task,data,check)=>data.evidence && data.title==="甲"?{issues:["仍无依据"]}:run(label,task,data,check);
	const result=await reviseManuscript(o);
	assert.equal(o.inputs[0].content,"统稿论断[E1][E2]");
	assert.equal(result.reports[0].decisions[0].status,"unresolved");
	assert.ok(result.quality.issues.some(x=>x.includes("仍无依据")));
});

test("unverified placeholder never publishes an empty section",async()=>{
	const o=fixture(),run=o.job;
	o.job=(label,task,data,check)=>data.evidence && data.title==="乙"?{issues:["尚缺证据"]}:run(label,task,data,check);
	await assert.rejects(reviseManuscript(o),/补写未通过/);
	assert.equal(o.inputs[0].content,"分节原稿0");
	assert.ok(incompleteBody("【本节待人工核对引文，原文见分章原稿】\n\n\x60\x60\x60figure-slot\ncaption: 图\n\x60\x60\x60"));
	assert.ok(!incompleteBody("原稿的适用范围仍有待补充。"));
});

test("targeted API rejects a replaced base without dispatching ordinary composition",async()=>{
	const {review,raw}=fixture();
	raw.sections={s:{id:"s",reviewId:"r",order:1}};
	const service={...reviewIntegrateMethods,reviewStore:()=>({snapshot:async()=>raw}),requireReview:()=>review,reviewArticleDir:async()=>"."};
	await assert.rejects(service.reviewIntegrate({projectId:"project",reviewId:"r",mode:"targeted",sourceRevisionId:"old"}),/版本已变化/);
});

test("invalid model output is isolated while provider failure stops the pass",async()=>{
	const o=fixture(),run=o.job;
	o.job=(label,task,data,check)=>{
		if(data.key==="S1") throw Object.assign(Error("bad format"),{invalidEditorOutput:true});
		return run(label,task,data,check);
	};
	const result=await reviseManuscript(o);
	assert.ok(result.quality.issues.some(x=>x.includes("bad format")));
	assert.equal(o.inputs[1].content,"恢复[E2]");
	const failed=fixture(),base=failed.job;
	failed.job=(label,task,data,check)=>{
		if(data.key==="S1") throw Object.assign(Error("outage"),{providerFailure:true});
		return base(label,task,data,check);
	};
	await assert.rejects(reviseManuscript(failed),/outage/);
});
