import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const runtimeDir=fileURLToPath(new URL('../scripts/runtime',import.meta.url));
function findPython(snippet='import sys; print(sys.version_info[0])'){
 const candidates=[
  process.env.IBM_PLOT_PYTHON,
  process.env.APPDATA?join(process.env.APPDATA,'tokenworks-desktop-harness','lab-agent','.venv','Scripts','python.exe'):'',
  'python3',
  'python'
 ].filter(Boolean);
 for(const bin of candidates){
  if(bin.includes('\\')||bin.includes('/')){if(!existsSync(bin))continue;}
  try{
   execFileSync(bin,['-c',snippet],{stdio:'pipe'});
   return bin;
  }catch{}
 }
 return null;
}

const py=findPython();
const pyWithPandas=findPython('import pandas; print(1)');

test('plot_job.inspect_table 支持 rawPreview、空白分隔文本与声明式 extraction（去噪/取反/复孔 Mean+SD）',{skip:!pyWithPandas},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dsh-plot-py-'));
 try{
  const rawTxt=join(dir,'chi_scan.txt');
  await writeFile(rawTxt,[
   'Instrument: CHI660E Electrochemical Workstation',
   'Scan Rate: 50 mV/s',
   '',
   'Time  Rep1  Rep2  Rep3  ImZ',
   '(s)   (mA)  (mA)  (mA)  (Ohm)',
   '0     10    12    14    -5.0',
   '1     20    22    24    -8.5',
   '2     30    33    36    -12.0'
  ].join('\n'),'utf8');

  const script=`
import json, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_job
out_raw = plot_job.inspect_table({
  "path": ${JSON.stringify(rawTxt)},
  "output": ${JSON.stringify(dir)},
  "headerRow": 0,
  "rawPreview": True,
  "allowRawFallback": True
})
out_ext = plot_job.inspect_table({
  "path": ${JSON.stringify(rawTxt)},
  "output": ${JSON.stringify(dir)},
  "extraction": {
    "headerRow": 2,
    "skipRowsAfterHeader": 1,
    "delimiter": "whitespace",
    "negateCols": [4],
    "replicateGroups": [{"name": "Current", "cols": [1, 2, 3]}]
  }
})
print(json.dumps({"raw": out_raw, "ext": out_ext}, ensure_ascii=False))
`;
  const res=JSON.parse(execFileSync(pyWithPandas,['-c',script],{encoding:'utf8'}));
  assert.ok(Array.isArray(res.raw.rawLines));
  assert.ok(res.raw.rawLines.length>=5);
  assert.equal(res.ext.rows,3);
  const names=res.ext.columns.map(c=>c.name);
  assert.ok(names.includes('Current'));
  assert.ok(names.includes('Current (SD)'));
  assert.ok(names.includes('ImZ'));
  const imzIdx=res.ext.columns.findIndex(c=>c.name==='ImZ');
  assert.equal(Number(res.ext.sample[0][imzIdx]),5);
  const curIdx=res.ext.columns.findIndex(c=>c.name==='Current');
  assert.equal(Number(res.ext.sample[0][curIdx]),12);
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});

test('plot_job.inspect_table 规范化多行表头中的换行符而不清空数据表',{skip:!pyWithPandas},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dsh-plot-nlhdr-'));
 try{
  const csvPath=join(dir,'multiline_header.csv');
  await writeFile(csvPath,'电极,"盐水–纯水–盐水\n21:09:22","均质纯水琼脂\n21:12:14"\n1,2.079495,224.006045\n2,2.309231,483.668456\n','utf8');
  const script=`
import json, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_job
out = plot_job.inspect_table({
  "path": ${JSON.stringify(csvPath)},
  "output": ${JSON.stringify(dir)},
  "headerRow": 0
})
print(json.dumps(out, ensure_ascii=False))
`;
  const res=JSON.parse(execFileSync(pyWithPandas,['-c',script],{encoding:'utf8'}));
  assert.equal(res.rows,2);
  assert.deepEqual(res.columns.map(c=>c.name),['电极','盐水–纯水–盐水 21:09:22','均质纯水琼脂 21:12:14']);
  assert.ok(res.columns.every(c=>c.type==='number'));
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});

test('plot_job.inspect_table 自动剔除全空行并支持 dropFooterRows / keepRowsWhereNotEmpty / coerceNumericCols',{skip:!pyWithPandas},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dsh-plot-clean-'));
 try{
  const csvPath=join(dir,'messy.csv');
  await writeFile(csvPath,[
   'Group,Val1,Val2',
   'A,10.5%,12.0',
   'B,NA,14.5',
   'C,18.2 ± 0.3,--',
   ',,',
   '注：n=3,,'
  ].join('\n'),'utf8');
  const script=`
import json, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_job
out = plot_job.inspect_table({
  "path": ${JSON.stringify(csvPath)},
  "output": ${JSON.stringify(dir)},
  "extraction": {
    "headerRow": 0,
    "dropEmptyRows": True,
    "dropFooterRows": 1,
    "keepRowsWhereNotEmpty": [0],
    "coerceNumericCols": [1, 2]
  }
})
print(json.dumps(out, ensure_ascii=False))
`;
  const res=JSON.parse(execFileSync(pyWithPandas,['-c',script],{encoding:'utf8'}));
  assert.equal(res.rows,3);
  assert.equal(res.columns[1].type,'number');
  assert.equal(res.columns[1].missing,1);
  assert.equal(res.columns[2].type,'number');
  assert.equal(res.columns[2].missing,1);
  assert.equal(Number(res.sample[0][1]),10.5);
  assert.equal(Number(res.sample[2][1]),18.2);
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});

test('plot_job.inspect_table 对单次有效观测的复孔保留缺失 SD 而非伪造 0',{skip:!pyWithPandas},async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dsh-plot-sd-'));
 try{
  const csvPath=join(dir,'incomplete.csv');
  await writeFile(csvPath,'X,R1,R2,R3\n0,10,,\n1,20,22,24\n','utf8');
  const script=`
import json, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_job
out = plot_job.inspect_table({
  "path": ${JSON.stringify(csvPath)},
  "output": ${JSON.stringify(dir)},
  "extraction": {"headerRow": 0, "replicateGroups": [{"name": "Val", "cols": [1, 2, 3]}]}
})
print(json.dumps(out, ensure_ascii=False))
`;
  const res=JSON.parse(execFileSync(pyWithPandas,['-c',script],{encoding:'utf8'}));
  const sdIdx=res.columns.findIndex(c=>c.name==='Val (SD)');
  assert.equal(res.sample[0][sdIdx],null);
  assert.equal(Number(res.sample[1][sdIdx]),2);
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});

test('plot_editor 支持 openFrame 开放式坐标框与 yErrCols 槽位偏移',{skip:!py},()=>{
 const script=`
import json, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_editor
spec = {
  "kind": "line_symbol",
  "palette": "classic",
  "lineWidth": 1.5,
  "lineStyle": "solid",
  "symbolSize": 8,
  "xCol": 0,
  "yCols": [1, 3],
  "yErrCols": {"1": 2, "3": 4},
  "openFrame": True,
  "series": [
    {"column": 1, "color": "#1F77B4", "lineWidth": 2, "errColor": "#000000", "errLineWidth": 1.25, "errCapWidth": 6},
    {"column": 3, "color": "#D62728", "lineWidth": 2}
  ]
}
cmds = plot_editor.series_commands(spec, [1, 3])
print(json.dumps({"cmds": cmds}, ensure_ascii=False))
`;
 const res=JSON.parse(execFileSync(py,['-c',script],{encoding:'utf8'}));
 assert.equal(typeof res.cmds,'string');
 assert.ok(res.cmds.includes('range ibmSeries0=!1;'));
 assert.ok(res.cmds.includes('range ibmErr0=!2;'));
 assert.ok(res.cmds.includes('set ibmErr0 -c color(0,0,0);'));
 assert.ok(res.cmds.includes('set ibmErr0 -w 625;'));
 assert.ok(res.cmds.includes('set ibmErr0 -erw 1.25;'));
 assert.ok(res.cmds.includes('set ibmErr0 -erwc 6;'));
 assert.ok(res.cmds.includes('set ibmErr0 -erdy 0;'));
 assert.ok(res.cmds.includes('set ibmErr0 -erft 0;'));
 assert.ok(res.cmds.includes('range ibmSeries1=!3;'));
 assert.ok(res.cmds.includes('range ibmErr1=!4;'));
 assert.ok(res.cmds.includes('set ibmErr1 -c color(214,39,40);'));
 assert.ok(!res.cmds.includes('set ibmErr1 -erwc'));
});

test('plot_session 在清空 errCapWidth 时触发重建以恢复自动端帽宽度',{skip:!py},()=>{
 const script=`
import sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_session
old_s = {"yCols": [1], "series": [{"column": 1, "errCapWidth": 6}]}
new_cleared = {"yCols": [1], "series": [{"column": 1}]}
new_changed = {"yCols": [1], "series": [{"column": 1, "errCapWidth": 10}]}
new_zero = {"yCols": [1], "series": [{"column": 1, "errCapWidth": 0}]}
assert plot_session.cleared_err_cap(old_s, new_cleared) is True
assert plot_session.cleared_err_cap(old_s, new_changed) is False
assert plot_session.cleared_err_cap(old_s, new_zero) is False
assert plot_session.cleared_err_cap(new_cleared, new_changed) is False
print("ok")
`;
 assert.equal(execFileSync(py,['-c',script],{encoding:'utf8'}).trim(),'ok');
});

test('plot_editor panels 模式保留各面板误差棒绑定与样式',{skip:!py},()=>{
 const script=`
import asyncio, json, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_editor
spec = {
  "kind": "line_symbol",
  "palette": "classic",
  "lineWidth": 1.5,
  "lineStyle": "solid",
  "symbolSize": 8,
  "widthCm": 12,
  "heightCm": 8,
  "fontFamily": "Arial",
  "fontSize": 12,
  "titleSize": 14,
  "xLabel": "Time",
  "yLabel": "Signal",
  "titleText": "",
  "showLegend": False,
  "legendX": 0.7,
  "legendY": 0.15,
  "legendFrame": False,
  "xAxis": {"scale": "linear"},
  "yAxis": {"scale": "linear"},
  "xTitleStyle": {},
  "yTitleStyle": {},
  "titleStyle": {},
  "legendStyle": {},
  "annotations": [],
  "xCol": 0,
  "yCols": [1, 3],
  "yErrCols": {"1": 2, "3": 4},
  "layout": {"mode": "panels", "columns": 2, "gap": 8, "labels": False, "panels": []},
  "series": [
    {"column": 1, "color": "#1F77B4", "lineWidth": 2},
    {"column": 3, "color": "#D62728", "lineWidth": 2}
  ]
}
calls = []
async def fake_call(tool_name, /, **kwargs):
    calls.append({"name": tool_name, "kwargs": kwargs})
    return {}
asyncio.run(plot_editor.add_panels(fake_call, "G1", {"book_name": "Book1", "sheet_name": "Sheet1"}, spec))
panel_cmds = plot_editor.series_commands(spec, [3])
print(json.dumps({"calls": calls, "panel_cmds": panel_cmds}, ensure_ascii=False))
`;
 const res=JSON.parse(execFileSync(py,['-c',script],{encoding:'utf8'}));
 const plotxyCall=res.calls.find(c=>c.name==='origin_run_labtalk'&&String(c.kwargs.script||'').includes('plotxy'));
 assert.ok(plotxyCall,'expected LabTalk plotxy call for panel with error bar');
 assert.ok(plotxyCall.kwargs.script.includes('wks.col5.type=3;'));
 assert.ok(plotxyCall.kwargs.script.includes('(1,4,5)'));
 assert.ok(plotxyCall.kwargs.script.includes('ogl:=[G1]2!'));
 assert.ok(res.panel_cmds.includes('range ibmSeries0=!1;'));
 assert.ok(res.panel_cmds.includes('range ibmErr0=!2;'));
 assert.ok(res.panel_cmds.includes('set ibmErr0 -s 1;'));
});

test('plot_job.py 使用原生 LabTalk plotxy 绘制误差棒并对不支持图型显式报错',{skip:!py},()=>{
 const script=`
import inspect, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_job
src = inspect.getsource(plot_job.render_origin)
assert "暂不支持误差棒" in src
assert "plotxy iy:=" in src
assert ".type=3;" in src
print("ok")
`;
 assert.equal(execFileSync(py,['-c',script],{encoding:'utf8'}).trim(),'ok');
});

test('母包 plotRecordSchema 兼容子插件写入的 openFrame、yErrCols、guided 与深表头行号',async()=>{
 const {plotRecordSchema}=await import('../src/plot/models.js');
 const f={path:'C:/proj/a.png',fileName:'a.png',sha256:'a'.repeat(64),byteLength:10};
 const spec={kind:'line_symbol',xCol:0,yCols:[1],openFrame:true,yErrCols:{'1':2},series:[{column:1,errColor:'#112233',errLineWidth:1.5,errCapWidth:8}]};
 const parsed=plotRecordSchema.parse({
  id:'plot-1',
  projectId:'proj-1',
  date:'2026-12-22',
  topic:'误差棒测试',
  createdAt:'2026-12-22T00:00:00.000Z',
  updatedAt:'2026-12-22T00:00:00.000Z',
  workflow:{
   version:1,
   status:'completed',
   stage:'已自动保存',
   revision:2,
   raw:f,
   headerRow:150,
   selection:{xCol:0,yCols:[1],headerRow:150},
   guided:{phase:'ready',needsAttention:false,questions:[]},
   spec,
   renderedSpec:spec,
   savedSpec:spec,
   history:[{savedAt:'2026-12-22T00:00:00.000Z',spec,artifacts:{preview:f,pdf:f,origin:f}}]
  }
 });
 assert.equal(parsed.workflow.spec.openFrame,true);
 assert.deepEqual(parsed.workflow.spec.yErrCols,{'1':2});
 assert.equal(parsed.workflow.guided.phase,'ready');
 assert.equal(parsed.workflow.history[0].spec.openFrame,true);
 // 彻底解耦：子插件未来新增任意图型与字段时，母包归档校验必须无损透传
 const future=plotRecordSchema.parse({
  id:'plot-future',
  projectId:'proj-1',
  date:'2026-12-23',
  topic:'未来图型透传测试',
  createdAt:'2026-12-23T00:00:00.000Z',
  updatedAt:'2026-12-23T00:00:00.000Z',
  futureTopField:'ok',
  workflow:{version:1,status:'completed',stage:'done',spec:{kind:'future_radar_chart',futureOption:{enabled:true}}}
 });
 assert.equal(future.futureTopField,'ok');
 assert.equal(future.workflow.spec.kind,'future_radar_chart');
 assert.equal(future.workflow.spec.futureOption.enabled,true);
});

test('plot_editor 支持反向坐标轴、断轴、双 Y 轴与画中画局部放大',{skip:!py},()=>{
 const script=`
import asyncio, json, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_editor
spec = {
  "kind": "line",
  "palette": "classic",
  "lineWidth": 2,
  "lineStyle": "solid",
  "symbolSize": 6,
  "widthCm": 12,
  "heightCm": 8,
  "fontFamily": "Arial",
  "fontSize": 12,
  "titleSize": 14,
  "xLabel": "Wavenumber",
  "yLabel": "Absorbance",
  "y2Label": "Phase (deg)",
  "titleText": "",
  "showLegend": False,
  "legendX": 0.7,
  "legendY": 0.15,
  "legendFrame": False,
  "xAxis": {"scale": "linear", "reverse": True, "breaks": [{"from": 1800, "to": 2600, "position": 45}]},
  "yAxis": {"scale": "linear"},
  "yAxis2": {"scale": "linear", "min": -90, "max": 0, "reverse": False},
  "inset": {"enabled": True, "xMin": 400, "xMax": 1000, "yMin": 0, "yMax": 0.5, "left": 55, "top": 12, "width": 36, "height": 34, "showBox": True},
  "xTitleStyle": {},
  "yTitleStyle": {},
  "y2TitleStyle": {},
  "titleStyle": {},
  "legendStyle": {},
  "annotations": [],
  "xCol": 0,
  "yCols": [1, 2],
  "yErrCols": {},
  "layout": {"mode": "single", "columns": 2, "gap": 8, "labels": False, "panels": []},
  "series": [
    {"column": 1, "yAxis": "left", "color": "#000000"},
    {"column": 2, "yAxis": "right", "color": "#0000FF"}
  ]
}
left_cols, right_cols = plot_editor.split_y_axes(spec)
assert left_cols == [1] and right_cols == [2]
calls = []
async def fake_call(tool_name, /, **kwargs):
    calls.append({"name": tool_name, "kwargs": kwargs})
    return {}
asyncio.run(plot_editor.apply_editor(fake_call, "G1", spec, left_cols, settle=False))
asyncio.run(plot_editor.add_double_y_layer(fake_call, "G1", {"book_name": "B1", "sheet_name": "S1"}, {**spec, "showLegend": True}, right_cols, column_names=["Wavenumber", "Abs", "Phase"]))
asyncio.run(plot_editor.add_inset_layer(fake_call, "G1", {"book_name": "B1", "sheet_name": "S1"}, spec, left_cols, layer_index=3))
scripts = " ".join(c["kwargs"].get("script", "") for c in calls if c["name"] == "origin_run_labtalk")
legend_calls = [c["kwargs"].get("text", "") for c in calls if c["name"] == "origin_format_legend"]
assert any("\\l(1.1) Abs" in t and "\\l(2.1) Phase" in t for t in legend_calls)
assert "layer.x.reverse=1;" in scripts
assert "layer.y.type=0;" in scripts
log_calls = []
async def fake_log_call(tool_name, /, **kwargs):
    log_calls.append({"name": tool_name, "kwargs": kwargs})
    return {}
asyncio.run(plot_editor.apply_editor(fake_log_call, "G1", {**spec, "yAxis": {"scale": "log10"}}, left_cols, settle=False))
log_scripts = " ".join(c["kwargs"].get("script", "") for c in log_calls if c["name"] == "origin_run_labtalk")
assert "layer.y.type=2;" in log_scripts
assert "layer -a;" in log_scripts
assert any(c["name"] == "origin_set_axis" and c["kwargs"].get("axis") == "y" and c["kwargs"].get("scale") == "log10" for c in log_calls)
assert "layer.x.breaks.enable=1; layer.x.breaks.count=1;" in scripts
assert "layer.x.break1.from=1800; layer.x.break1.to=2600;" in scripts
assert "layer -n Y;" in scripts
assert "ogl:=[G1]2!;" in scripts
assert "layer -n; layer -s 3;" in scripts
assert "ogl:=[G1]3!;" in scripts
assert "draw -n ibmInsetBox -r 400 0 1000 0.5;" in scripts
# Verify reversed-axis readback matches flipped screen coordinate
async def fake_readback(tool_name, /, **kwargs):
    return {"message_log": {"lines": ["layer.x.from=0", "layer.x.to=100", "layer.y.from=0", "layer.y.to=100", "legend.x=32", "legend.y=85"]}}
rb = asyncio.run(plot_editor.editor_readback(fake_readback, "G1", {**spec, "showLegend": True, "legendX": 0.68, "legendY": 0.15}))
assert rb["passed"] is True, f"expected reversed readback to pass, got {rb}"
import plot_session
assert plot_session.has_secondary_layers(spec) is True
assert plot_session.has_secondary_layers({**spec, "inset": {"enabled": False}, "series": [{"column": 1}]}) is False
print("ok")
`;
 assert.equal(execFileSync(py,['-c',script],{encoding:'utf8'}).trim(),'ok');
});

test('plot_editor 支持单向误差棒、误差阴影带、叠加散点与显著性支架',{skip:!py},()=>{
 const script=`
import asyncio, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_editor
spec = {
  "kind": "line",
  "palette": "classic",
  "lineWidth": 2,
  "lineStyle": "solid",
  "symbolSize": 6,
  "widthCm": 12,
  "heightCm": 8,
  "fontFamily": "Arial",
  "fontSize": 12,
  "titleSize": 14,
  "xLabel": "Time",
  "yLabel": "Signal",
  "titleText": "",
  "showLegend": False,
  "legendX": 0.7,
  "legendY": 0.15,
  "legendFrame": False,
  "xAxis": {"scale": "linear"},
  "yAxis": {"scale": "linear"},
  "xTitleStyle": {},
  "yTitleStyle": {},
  "titleStyle": {},
  "legendStyle": {},
  "annotations": [{"id": "sig1", "kind": "bracket", "text": "***", "x": 0.2, "y": 0.18, "x2": 0.6, "drop": 0.04, "lineWidth": 1.5, "style": {}}],
  "xCol": 0,
  "yCols": [1],
  "yErrCols": {"1": 2},
  "layout": {"mode": "single", "columns": 2, "gap": 8, "labels": False, "panels": []},
  "series": [{"column": 1, "errDirection": "plus", "errStyle": "band", "errBandOpacity": 0.3}]
}
cmds = plot_editor.series_commands(spec, [1])
assert "set ibmErr0 -erdy 1;" in cmds
assert "set ibmErr0 -erft 1;" in cmds
assert "layer.plot2.transparency=70;" in cmds
box_cmds = plot_editor.series_commands({**spec, "kind": "box", "yErrCols": {}, "series": [{"column": 1, "showPoints": True}]}, [1])
assert "layer.plot1.boxchart.type=2;" in box_cmds
calls = []
async def fake_call(tool_name, /, **kwargs):
    calls.append({"name": tool_name, "kwargs": kwargs})
    return {}
asyncio.run(plot_editor.apply_editor(fake_call, "G1", spec, [1], settle=False))
scripts = " ".join(c["kwargs"].get("script", "") for c in calls if c["name"] == "origin_run_labtalk")
assert "draw -n ibmNote0L -l" in scripts
assert "draw -n ibmNote0T -l" in scripts
assert "draw -n ibmNote0R -l" in scripts
assert any(c["name"] == "origin_add_graph_label" and c["kwargs"].get("text") == "***" for c in calls)
print("ok")
`;
 assert.equal(execFileSync(py,['-c',script],{encoding:'utf8'}).trim(),'ok');
});

test('plot_fit 曲线拟合与 plot_editor 参考线/高亮区间支持',{skip:!pyWithPandas},()=>{
 const script=`
import asyncio, math, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_fit, plot_editor
lin = plot_fit.compute_curve_fit([0, 1, 2, 3, 4], [1, 3, 5, 7, 9], kind="linear")
assert lin is not None and abs(lin["r2"] - 1.0) < 1e-9 and "R^2 = 1.0000" in lin["equation"]
p2 = plot_fit.compute_curve_fit([0, 1, 2, 3, 4], [0, 1, 4, 9, 16], kind="poly2")
assert p2 is not None and p2["r2"] > 0.999
ef = plot_fit.compute_curve_fit([100, 101, 102, 103], [1, 2, 4, 8], kind="exp")
assert ef is not None and ef["r2"] > 0.999
g_x = [i * 0.5 for i in range(-6, 7)]
g_y = [2.0 * math.exp(-0.5 * (t / 1.0) ** 2) + 0.1 for t in g_x]
g = plot_fit.compute_curve_fit(g_x, g_y, kind="gaussian")
assert g is not None and g["r2"] > 0.95
s_x = [-4, -2, -1, 0, 1, 2, 4]
s_y = [1.0 / (1.0 + math.exp(-t)) for t in s_x]
sg = plot_fit.compute_curve_fit(s_x, s_y, kind="sigmoid")
assert sg is not None and sg["r2"] > 0.95
spec = {
  "kind": "scatter",
  "palette": "classic",
  "lineWidth": 2,
  "lineStyle": "solid",
  "symbolSize": 6,
  "widthCm": 12,
  "heightCm": 8,
  "fontFamily": "Arial",
  "fontSize": 12,
  "titleSize": 14,
  "xLabel": "X",
  "yLabel": "Y",
  "titleText": "",
  "showLegend": False,
  "legendX": 0.7,
  "legendY": 0.15,
  "legendFrame": False,
  "xAxis": {"scale": "linear"},
  "yAxis": {"scale": "linear"},
  "xTitleStyle": {},
  "yTitleStyle": {},
  "titleStyle": {},
  "legendStyle": {},
  "annotations": [],
  "referenceLines": [{"id": "ref1", "axis": "y", "value": 5, "label": "Threshold", "color": "#FF0000", "lineWidth": 1.5, "lineStyle": 1}],
  "referenceBands": [{"id": "band1", "axis": "x", "from": 1, "to": 3, "color": "#3B82F6", "opacity": 0.2}],
  "xCol": 0,
  "yCols": [1],
  "yErrCols": {},
  "layout": {"mode": "single", "columns": 2, "gap": 8, "labels": False, "panels": []},
  "series": [{"column": 1}]
}
calls = []
async def fake_call(tool_name, /, **kwargs):
    calls.append({"name": tool_name, "kwargs": kwargs})
    return {}
asyncio.run(plot_editor.apply_editor(fake_call, "G1", spec, [1], settle=False))
scripts = " ".join(c["kwargs"].get("script", "") for c in calls if c["name"] == "origin_run_labtalk")
assert "draw -n ibmRefBand0 -b;" in scripts
assert "ibmRefBand0.behind=1;" in scripts
assert "draw -n ibmRefLine0 -l {layer.x.from,5,layer.x.to,5};" in scripts
assert any(c["name"] == "origin_add_graph_label" and c["kwargs"].get("text") == "Threshold" for c in calls)
print("ok")
`;
 assert.equal(execFileSync(pyWithPandas,['-c',script],{encoding:'utf8'}).trim(),'ok');
});

test('plot_editor 与 plot_job 支持 stacked_lines、stacked_column、area、violin、heatmap 新图型',{skip:!py},async()=>{
 const {plotSpecSchema}=await import('../src/plot/workspace.js');
 for(const spec of [
  {kind:'stacked_lines',xCol:0,yCols:[1,2],stackOffset:5},
  {kind:'stacked_column',xCol:0,yCols:[1,2]},
  {kind:'area',xCol:0,yCols:[1]},
  {kind:'violin',yCols:[1,2]},
  {kind:'heatmap',yCols:[1,2,3]}
 ]){
  assert.equal(plotSpecSchema.parse(spec).kind,spec.kind);
 }
 const script=`
import inspect, sys
sys.path.insert(0, ${JSON.stringify(runtimeDir)})
import plot_editor, plot_job
v_cmds = plot_editor.series_commands({"kind": "violin", "palette": "classic", "lineWidth": 2, "lineStyle": "solid", "symbolSize": 6, "yCols": [1], "series": [{"column": 1, "showPoints": True}]}, [1])
assert "layer.plot1.boxchart.type=6;" in v_cmds
h_cmds = plot_editor.series_commands({"kind": "heatmap", "palette": "classic", "lineWidth": 2, "lineStyle": "solid", "symbolSize": 6, "yCols": [1, 2], "series": []}, [1, 2])
assert h_cmds == ""
a_cmds = plot_editor.series_commands({"kind": "area", "palette": "classic", "lineWidth": 2, "lineStyle": "solid", "symbolSize": 6, "yCols": [1], "series": [{"column": 1, "fillColor": "#3B82F6"}]}, [1])
assert "-pfb color(59,130,246);" in a_cmds
src = inspect.getsource(plot_job.render_origin)
assert "stacked_lines" in src and "stacked_column" in src and "w2m -r 2 method:=direct" in src and "plot:=204" in src
print("ok")
`;
 assert.equal(execFileSync(py,['-c',script],{encoding:'utf8'}).trim(),'ok');
});
