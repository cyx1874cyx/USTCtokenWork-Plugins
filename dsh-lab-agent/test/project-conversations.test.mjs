import test from "node:test";
import assert from "node:assert/strict";
import {setImmediate as tick} from "node:timers/promises";
import {ProjectConversations} from "../lib/core/project-conversations.js";

test("project archives bound concurrent writes across startup and close, even after failures",async()=>{
 const archives=new ProjectConversations({}, {get:()=>true});
 const seen=new Set();
 let active=0,peak=0;
 archives.write=async(projectId,sessionId)=>{
  if(seen.has(sessionId)) throw Error("duplicate");
  seen.add(sessionId);
  peak=Math.max(peak,++active);
  await tick();
  active--;
  if(sessionId==="bad") throw Error("failed write");
 };
 const bad=assert.rejects(archives.save("broken","bad"),/failed write/);
 const current=archives.save("a","running");
 const same=archives.save("a","running");
 for(let i=0;i<520;i++) archives.schedule("project"+i%3,"session"+i);
 await Promise.all([bad,current,same,archives.close()]);
 assert.equal(peak,2);
 assert.equal(active,0);
 assert.equal(seen.size,522);
 assert.equal(archives.jobs.size,0);
 assert.equal(archives.pending.size,0);
 assert.equal(archives.errors.get("broken"),"failed write");
});
