import test from "node:test";
import assert from "node:assert/strict";
import {fitManuscript} from "../lib/review/manuscript-budget.js";
import {editNarrative} from "../lib/review/narrative.js";
import {verifyText} from "../lib/review/composition.js";

const bytes=(task,data)=>Buffer.byteLength(task+JSON.stringify(data));
const keys=t=>[...t.matchAll(/\[E(\d+)\]/g)].map(m=>Number(m[1]));

test("an oversized manuscript gets a validated index without changing source text",async()=>{
	const rows=Array.from({length:6},(_,i)=>({key:"S"+i,title:"标题",text:"测试".repeat(21000)+"[E1]"}));
	const seen=[];
	const job=async(label,task,data,check)=>{
		assert.ok(job.fits(task,data));
		const notes=data.passages.map(({key,part,text})=>{
			seen.push(text);
			return {key,part,text:text.includes("[E1]")?"判断[E1]":"上下文"};
		});
		assert.throws(()=>check({notes:notes.map(n=>({...n,text:"越界[E2]"}))}));
		check({notes});
		return {notes};
	};
	job.fits=(task,data)=>bytes(task,data)<=414000;
	const result=await fitManuscript(job,"核验",rows,body=>({body}));
	assert.equal(seen.join(""),rows.map(r=>r.text).join(""));
	assert.equal(result.length,6);
	assert.ok(result.every(r=>r.condensed && r.text.endsWith("[E1]")));
	assert.equal(await fitManuscript(job,"核验",result,body=>({body})),result);
});

test("evidence markers survive every internal cut at the passage byte limit",async()=>{
	const marker="[E123]";
	const rows=Array.from({length:marker.length-1},(_,i)=>({
		key:"S"+i,title:"标题",text:"a".repeat(119999-i)+marker+"中文"
	}));
	const seen=[];
	const job=async(label,task,{passages},check)=>{
		const notes=passages.map(({key,part,text})=>{
			seen.push(text);
			assert.ok(Buffer.byteLength(text)<=120000);
			if(part===2) assert.equal(text,marker+"中文");
			return {key,part,text:part===2?"判断"+marker:"上下文"};
		});
		assert.throws(()=>check({notes:notes.map(n=>({...n,text:"遗漏"}))}));
		check({notes});
		return {notes};
	};
	job.fits=(task,data)=>bytes(task,data)<=414000;
	const result=await fitManuscript(job,"核验",rows,body=>({body}));
	assert.equal(seen.join(""),rows.map(r=>r.text).join(""));
	assert.ok(result.every(r=>r.text.endsWith(marker)));
});

test("review can read a full draft despite large plans and only targeted sections change",async()=>{
	const rows=Array.from({length:4},(_,i)=>({key:"S"+i,title:"节"+i,content:"论据".repeat(12000)+"[E1]"}));
	const plan={question:"问题",thesis:"判断",sections:Object.fromEntries(rows.map(r=>[r.key,{claim:"判断".repeat(10000)}]))};
	const chapters=[{root:{title:"甲"},members:rows.slice(0,3)},{root:{title:"乙"},members:rows.slice(3)}];
	const seen=[];
	const job=async(label,task,data,check)=>{
		assert.ok(job.fits(task,data));
		let result;
		if(data.manuscript) {
			assert.ok(!job.fits(task,{...data,plan}));
			assert.equal(data.manuscript.length,4);
			assert.equal(data.plan.sections,undefined);
			result={directives:["S0","S1","S2"].map(key=>({key,instruction:"合并重复"})),issues:[]};
		} else {
			assert.equal(data.chapter,"甲");
			seen.push(...data.changes.map(c=>c.key));
			result={edits:data.changes.map(({key})=>({key,text:"归纳[E1]",reason:"去重"})),issues:[]};
			result.edits.push({key:"S3",text:"越界修改[E1]",reason:"不应应用"});
		}
		check(result);
		return result;
	};
	job.fits=(task,data)=>bytes(task,data)<=350000;
	const result=await editNarrative(job,plan,rows,[{paperId:"a",title:"paper"}],verifyText,keys,chapters);
	assert.deepEqual(seen,["S0","S1","S2"]);
	assert.equal(result.changes.length,3);
	assert.ok(rows[3].content.startsWith("论据"));
	assert.ok(result.checks[0].issues.length);
});
