import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

test("PNG-only incremental preview tolerates missing SVG and rebuilds a closed graph once",()=>{
 const script=String.raw`
import asyncio, hashlib, tempfile
from pathlib import Path
import plot_session as ps
async def run(root):
 source=root/'data.csv'
 source.write_bytes(b'x,y')
 key=str(source.resolve())+':'+hashlib.sha256(source.read_bytes()).hexdigest()
 spec=dict(kind='column',layout={'mode':'single'},showLegend=True,legendX=.5,legendY=.5,xAxis={'scale':'linear'})
 args=dict(path=str(source),output=str(root),tier='preview',pngOnly=True,spec=spec)
 def seed():
  ps.sessions[key]=dict(graph='Test',folder='Owned',spec={**spec,'legendX':.25})
 calls=[]
 async def fake(tool,**kw):
  script=kw.get('script','')
  calls.append(script)
  if 'type:=png' in script and write_png:
   (root/'quick.png').write_bytes(b'png')
  return {'message_log':{'lines':['layer.left=10','layer.top=20','layer.width=50','layer.height=60']}}
 async def cold(req):
  assert req['tier']=='preview'
  calls.append('cold')
  return {'_session':{},'rebuilt':True}
 ps.call=fake
 ps.render_origin=cold
 ps.pixel_fingerprint=lambda path:{}
 seed()
 write_png=True
 result=await ps.process(args)
 assert result['scene']['layers'][0]['width']==.5 and 'svg' not in result
 assert 'legend.x=' in calls[0] and 'type:=svg' not in calls[0]
 seed()
 result=await ps.process({**args,'pngOnly':False})
 assert 'svg' not in result and result['preview']['byteLength']==3
 assert not any('svg' in command for command in calls)
 from plot_collision import check_spans
 def span(text,box):
  return dict(chars=[(ord(c),) for c in text],bbox=box,dir=(1,0))
 title=span('Time',[10,10,35,20])
 assert check_spans([title],50,50,['Time'])['status']=='clear'
 assert check_spans([title,span('12',[15,10,25,20])],50,50,['Time'])['conflicts']
 assert check_spans([title],30,50)['clipped']
 assert check_spans([],30,50)['status']=='unverified'
 (root/'quick.png').unlink()
 seed()
 write_png=False
 assert (await ps.process(args))['rebuilt']
 assert calls.count('cold')==1
 # Saving a preview-only session has no prior canvas to inherit.
 seed()
 ps.sessions[key]['importValidated']=True
 async def noop(*a,**kw):return {}
 ps.stabilize_geometry=ps.editor_readback=noop
 ps.text_boxes=lambda *a:{'status':'clear'}
 async def full(tool,**kw):
  if tool=='origin_list_project_folder':return {'folder':{'path':'Owned'}}
  return await fake(tool,**kw)
 ps.call=full
 for name in ('figure.png','figure.pdf','figure.opju'):(root/name).write_bytes(b'file')
 saved=await ps.process({**args,'tier':'full'})
 assert saved['canvas']==dict(left=.1,top=.2,width=.5,height=.6)
 ps.native_scene=noop
 assert 'canvas' not in await ps.process({**args,'tier':'full'})
with tempfile.TemporaryDirectory() as root:
 asyncio.run(run(Path(root)))
`;
 const result=spawnSync(process.platform==="win32"?"python":"python3",["-B","-c",script],{cwd:fileURLToPath(new URL("../scripts/runtime/",import.meta.url)),encoding:"utf8",timeout:15000});
 assert.equal(result.status,0,result.error?.message||result.stderr);
});
