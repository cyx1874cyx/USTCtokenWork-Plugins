"""Owned sequential Origin session worker. Protocol is newline-delimited JSON."""
import asyncio,contextlib,json,sys,hashlib,re,shutil,time
from pathlib import Path
sys.stdin.reconfigure(encoding='utf-8')
sys.path.insert(0,str(Path(__file__).resolve().parent))
from plot_job import preview_layer,render_origin,lt_quote,pixel_fingerprint,page_fit_command,stabilize_geometry,validate_imported_sheet
from plot_editor import apply_editor,editor_readback,svg_scene,coordinate,series_commands,native_spec

sessions={}
call_timings=[]
async def call(tool_name,/,**fields):
 from origin_mcp.tools._shared import mcp
 start=time.perf_counter();r=await mcp.call_tool(tool_name,fields);b=r[1]
 script=fields.get('script','');phase='export-svg' if 'type:=svg' in script else 'export-png' if 'type:=png' in script else 'fit' if 'pfit2l' in script else tool_name
 call_timings.append({'phase':phase,'ms':round((time.perf_counter()-start)*1000,2)})
 if not b.get('ok'):raise RuntimeError(b.get('message') or str(b))
 return b.get('data',{})
def structural(s):
 result={k:s.get(k) for k in ('kind','xCol','yCols','layout','widthCm','heightCm')}
 # Binning changes derived data, so rebuild the histogram with its requested
 # bin width rather than merely restyling stale cached counts.
 if s.get('kind')=='histogram':result['binWidths']=[(s0['column'],s0.get('binWidth')) for s0 in s.get('series',[]) if s0.get('binWidth') is not None]
 return result
def series_geometry_preserved(old_spec,new_spec,changed):
 if 'symbolSize' in changed:return False
 if 'series' not in changed:return True
 visual_only={'color','fillColor','borderColor','lineWidth','lineStyle','opacity','symbolFill','symbolEdgeWidth'}
 old_by_col={item.get('column'):item for item in old_spec.get('series',[])}
 new_by_col={item.get('column'):item for item in new_spec.get('series',[])}
 if set(old_by_col)!=set(new_by_col):return False
 for col,new_item in new_by_col.items():
  old_item=old_by_col[col]
  diff_keys={k for k in set(old_item)|set(new_item) if old_item.get(k)!=new_item.get(k)}
  if not diff_keys<=visual_only:return False
 return True
class MissingPreview(Exception):
 pass

async def process(args):
 try:
  return await render_session(args)
 except MissingPreview:
  (Path(args['output'])/'figure.svg').unlink(missing_ok=True)
  return await render_session(args)

async def render_session(args):
 source=Path(args['path']).resolve();key=str(source)+':'+hashlib.sha256(source.read_bytes()).hexdigest();old=sessions.get(key);spec=args['spec'];out=Path(args['output']);out.mkdir(parents=True,exist_ok=True)
 if not old or structural(old['spec'])!=structural(spec):
  tier='preview' if args.get('tier')=='preview' else 'full'
  initial=await render_origin({**args,'tier':tier,'_retain':True});session=initial.pop('_session');sessions[key]=session
  if old:await call('origin_delete_project_folder',path=old['folder'],recursive=True,confirm=True)
  return initial
 graph=old['graph']
 changed={k for k in spec if spec[k]!=old['spec'].get(k)}
 text_positions={'titleStyle':'ibmTitle','xTitleStyle':'xb','yTitleStyle':'yl'}
 series_visual={'lineWidth','series','palette','lineStyle','symbolSize'}
 fast=changed <= {*series_visual,'showLegend','legendX','legendY','pageFit',*text_positions} and spec['layout']['mode']!='panels' and spec['kind']!='bar'
 if fast and 'showLegend' in changed and spec.get('showLegend'):fast=False
 if fast and 'series' in changed:
  def series_legend_state(s):
   by_col={item.get('column'):item for item in s.get('series',[])}
   return [(col,by_col.get(col,{}).get('label'),bool(by_col.get(col,{}).get('visible',True))) for col in s.get('yCols',[])]
  if series_legend_state(old['spec'])!=series_legend_state(spec):fast=False
 for style_key in changed.intersection(text_positions):
  old_style=old['spec'].get(style_key,{})
  if {k for k in set(old_style)|set(spec[style_key]) if old_style.get(k)!=spec[style_key].get(k)}-{'x','y'}:fast=False
 multi=spec['layout']['mode']=='panels'
 pure_series_visual=fast and changed<=series_visual and series_geometry_preserved(old['spec'],spec,changed)
 in_place_preview=args.get('tier')=='preview' and fast and 'pageFit' not in changed
 folder=None;window=''
 if not in_place_preview:
  folder=(await call('origin_list_project_folder'))['folder']['path']
  active=await call('origin_run_labtalk',script='type "IBM_ACTIVE=%H";',capture_log=True)
  window=next((x.split('=',1)[1] for x in active.get('message_log',{}).get('lines',[]) if x.startswith('IBM_ACTIVE=')),'')
 try:
  # Remove app-owned labels before replay so deleted notes never survive.
  names=['ibmTitle']+[f'ibmNote{i}{suffix}' for i in range(len(old['spec'].get('annotations',[]))) for suffix in ('','A','B')]
  if not fast:
   for layer in range(len(spec['yCols']) if multi else 1):
    await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {layer+1}; '+''.join(f'label -r {n};' for n in names))
  if not fast:
   for layer in range(len(spec['yCols']) if multi else 1):
    for axis in ('x','y'):
     await call('origin_set_axis',graph_name=graph,layer_index=layer,axis=axis,scale=native_spec(spec)[axis+'Axis']['scale'])
    await apply_editor(call,graph,spec,[spec['yCols'][layer]] if multi else spec['yCols'],layer=layer,panel_number=layer if multi else None,column_names=old['columns'],settle=False)
  async def export(stem,kind,width=1800):
   await call('origin_run_labtalk',script=f'win -o {graph} {{expGraph -sw '+(f'tr1.width:={width} tr1.unit:=2 ' if kind=='png' else '')+f'type:={kind} path:={lt_quote(out)} filename:="{stem}" overwrite:=replace;}};')
  def artifact(name):
   p=out/name;b=p.read_bytes();return {'path':str(p),'fileName':name,'byteLength':len(b),'sha256':hashlib.sha256(b).hexdigest()}
  if args.get('tier')=='preview':
   # Fast preview path: combine LabTalk mutations + single PNG (and SVG only when geometry may change)
   # into one bridge round trip, skipping multi-pass geometry-check.png verification.
   inner=[]
   if fast and changed.intersection(series_visual):
    inner.append('layer -s 1; '+series_commands(spec,spec['yCols']))
   if fast:
    for a in ('x','y'):
     if 'legend'+a.upper() in changed:inner.append(f'legend.{a}={coordinate(a,spec["legend"+a.upper()],spec)};')
    for style_key in changed.intersection(text_positions):
     for axis in ('x','y'):
      if axis in spec[style_key]:inner.append(f'{text_positions[style_key]}.{axis}={coordinate(axis,spec[style_key][axis],spec)};')
   inner.append(f'legend.show={int(spec["showLegend"])}; draw -uwi;')
   cached_svg_path=Path(old['svg']['path']) if old.get('svg') and old['svg'].get('path') else None
   reuse_svg=pure_series_visual and cached_svg_path is not None and cached_svg_path.is_file() and old.get('scene') is not None
   export_cmds=f'expGraph -sw tr1.width:=900 tr1.unit:=2 type:=png path:={lt_quote(out)} filename:="quick" overwrite:=replace;'
   if not reuse_svg and not args.get('pngOnly'):
    export_cmds+=f' expGraph -sw type:=svg path:={lt_quote(out)} filename:="figure" overwrite:=replace;'
   if in_place_preview:
    # Single bridge round trip: run mutations + export inside win -o without changing active window/folder.
    await call('origin_run_labtalk',script=f'win -o {graph} {{'+' '.join(inner)+' '+export_cmds+'};')
   else:
    parts=[f'win -a {graph};',*inner]
    if 'pageFit' in changed or not fast:
     parts.append(page_fit_command(spec))
    parts.append(f'win -o {graph} {{{export_cmds}}};')
    await call('origin_run_labtalk',script=' '.join(parts))
   if not (out/'quick.png').is_file():
    # A closed graph can silently ignore win -o. Retry once via cold bootstrap.
    raise MissingPreview()
   old['spec']=spec
   if args.get('pngOnly') or (not reuse_svg and not (out/'figure.svg').is_file()):
    old['svg']=old['scene']=None
    frame=await preview_layer(call,graph) if args.get('pngOnly') else None
    return {'preview':artifact('quick.png'),'pixels':pixel_fingerprint(out/'quick.png'),'tier':'preview','previewLayer':frame}
   if reuse_svg:
    target_svg=out/'figure.svg'
    if cached_svg_path.resolve()!=target_svg.resolve():
     shutil.copyfile(cached_svg_path,target_svg)
    svg_art=artifact('figure.svg');scene=old['scene']
   else:
    svg_art=artifact('figure.svg');scene=svg_scene(out/'figure.svg')
   old['svg']=svg_art;old['scene']=scene
   return {'preview':artifact('quick.png'),'pixels':pixel_fingerprint(out/'quick.png'),'svg':svg_art,'scene':scene,'canvas':old.get('canvas'),'tier':'preview'}
  if not old.get('importValidated'):
   await validate_imported_sheet(call,source,old['sheet'],old['chosen'],native_columns=old.get('nativeColumns'),packed=bool(old.get('packed')),read_sample=args.get('layoutMode')!='fast-legacy-test')
   old['importValidated']=True
  if fast and changed.intersection(series_visual):
   await call('origin_run_labtalk',script=f'win -a {graph}; layer -s 1; '+series_commands(spec,spec['yCols']))
  if fast:
   positions=' '.join(f'legend.{a}={coordinate(a,spec["legend"+a.upper()],spec)};' for a in ('x','y') if 'legend'+a.upper() in changed)
   for style_key in changed.intersection(text_positions):
    positions+=' '.join(f'{text_positions[style_key]}.{axis}={coordinate(axis,spec[style_key][axis],spec)};' for axis in ('x','y') if axis in spec[style_key])
   if positions:await call('origin_run_labtalk',script=f'win -a {graph}; '+positions)
  await call('origin_run_labtalk',script=f'win -a {graph}; legend.show={int(spec["showLegend"])}; draw -uwi;')
  if 'pageFit' in changed and spec.get('pageFit')!='tight':
   await call('origin_run_labtalk',script=f'win -a {graph}; '+page_fit_command(spec))
  # A validated session retains font metrics for position/stroke-only edits.
  # Tight validation itself renders both snapshots; warming again is redundant.
  if not (fast and spec.get('pageFit')=='tight'):
   await export('figure','png',1800)
  old['spec']=spec
  page_bounds=await stabilize_geometry(call,graph,out,out/'figure.png',1800,tight=spec.get('pageFit')=='tight')
  await export('figure','pdf')
  await call('origin_run_labtalk',script=f'pe_save fname:={lt_quote(out/"figure.opju")} path:={lt_quote(old["folder"])} sub:=1 proj:=0;')
  readback=await editor_readback(call,graph,spec);readback['pageBounds']=page_bounds;readback['collision']={'status':'unverified','reason':'增量布局需检查文字区域'}
  await export('final-check','png')
  first=pixel_fingerprint(out/'figure.png');final=pixel_fingerprint(out/'final-check.png')
  if first!=final:raise RuntimeError('Origin 增量导出发生布局变化，请重试')
  svg_art=artifact('figure.svg');scene=svg_scene(out/'figure.svg');old['svg']=svg_art;old['scene']=scene
  return {'preview':artifact('figure.png'),'pdf':artifact('figure.pdf'),'origin':artifact('figure.opju'),'svg':svg_art,'scene':scene,'canvas':old.get('canvas'),'readback':readback,'pixelVerification':{'probe':first,'final':final,'equal':first==final}}
 except Exception:
  sessions.pop(key,None)
  with contextlib.suppress(Exception):
   await call('origin_delete_project_folder',path=old['folder'],recursive=True,confirm=True)
  raise
 finally:
  if folder is not None:
   await call('origin_set_project_folder',path=folder)
  if re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*',window):await call('origin_run_labtalk',script=f'win -a {window};')
async def main():
 for line in sys.stdin:
  try:
   req=json.loads(line)
   if req.get('close'):break
   call_timings.clear()
   with contextlib.redirect_stdout(sys.stderr):result=await process(req['args'])
   if req['args'].get('_profile'):result['_timings']=list(call_timings)
   print(json.dumps({'ok':True,'result':result},ensure_ascii=False),flush=True)
  except Exception as e:print(json.dumps({'ok':False,'error':str(e)},ensure_ascii=False),flush=True)
 for s in sessions.values():
  try:await call('origin_delete_project_folder',path=s['folder'],recursive=True,confirm=True)
  except Exception:pass
if __name__=='__main__':asyncio.run(main())
