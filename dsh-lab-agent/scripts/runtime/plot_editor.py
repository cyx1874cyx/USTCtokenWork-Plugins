"""Origin-native object adapter. No client-provided LabTalk is accepted.

Properties verified against docs.originlab.com/labtalk/ref/graphic-objs/,
layer-axis-obj/, layer-axis-label-obj/, layer-obj/ and draw-cmd/.
"""
import math
import re
import copy


TITLE_X=.5
TITLE_Y=.06
PALETTES={'classic':['#000000','#0000FF','#800020','#008B8B','#FFA500','#800080'],
          'blue':['#000000','#4169E1','#0000FF','#008B8B','#808000','#800080'],
          'warm':['#000000','#800020','#FF0000','#FFA500','#800080','#0000FF']}

def native_spec(spec):
    """The editor uses screen X/Y; Origin bar charts exchange the data axes."""
    if spec['kind']!='bar':return spec
    result=copy.deepcopy(spec)
    def style(value):
        converted={k:v for k,v in value.items() if k not in ('x','y')}
        if 'y' in value:converted['x']=1-value['y']
        if 'x' in value:converted['y']=1-value['x']
        return converted
    result['xAxis'],result['yAxis']=result['yAxis'],result['xAxis']
    result['xLabel'],result['yLabel']=spec['yLabel'],spec['xLabel']
    result['xTitleStyle'],result['yTitleStyle']=style(spec.get('yTitleStyle',{})),style(spec.get('xTitleStyle',{}))
    result['legendX'],result['legendY']=1-spec['legendY'],1-spec['legendX']
    result['titleStyle']=style({'x':TITLE_X,'y':TITLE_Y,**spec.get('titleStyle',{})})
    for note in result.get('annotations',[]):
        note['x'],note['y']=1-note['y'],1-note['x']
        if 'x2' in note and 'y2' in note:note['x2'],note['y2']=1-note['y2'],1-note['x2']
    return result


def exchanged_property(prop):
    parts=prop.split('.')
    if parts[0] in ('xb','yl'):parts[0]={'xb':'yl','yl':'xb'}[parts[0]]
    elif parts[0]=='layer' and len(parts)>1 and parts[1] in ('x','y'):parts[1]={'x':'y','y':'x'}[parts[1]]
    if parts[0]!='layer' and parts[-1] in ('x','y'):parts[-1]={'x':'y','y':'x'}[parts[-1]]
    return '.'.join(parts)


def physical_graph_info(info,spec):
    if spec['kind']!='bar':return info
    info=copy.deepcopy(info)
    for layer in info.get('layers',[]):
        axes=layer.get('axes',{})
        if 'x' in axes and 'y' in axes:axes['x'],axes['y']=axes['y'],axes['x']
    return info


def rgb(value):
    if not re.fullmatch(r'#[A-Fa-f0-9]{6}', value):
        raise ValueError('颜色必须为六位十六进制值')
    return tuple(int(value[i:i+2], 16) for i in (1, 3, 5))


def color(value):
    return 'color('+','.join(str(v) for v in rgb(value))+')'


def series_commands(spec, columns):
    """Replay every supported chart's visible styles, keyed to source columns.

    set -c only affects line/symbol edge. Filled plots require -pfb/-pbc;
    grouped templates must use independent edit mode before per-plot styling.
    Keep initial rendering and the retained-graph path on this single adapter.
    """
    commands=[];kind=spec['kind']
    if kind=='heatmap':
        return ''
    filled=kind in ('column','bar','box','histogram','stacked_column','area','violin')
    err_map={} if kind not in ('line','line_symbol','scatter','column') else {int(k):int(v) for k,v in (spec.get('yErrCols') or {}).items() if v is not None}
    slot=1
    for index,column in enumerate(columns):
        style=next((s for s in spec.get('series',[]) if s['column']==column),{})
        source_index=spec['yCols'].index(column)
        base=style.get('color',PALETTES[spec['palette']][source_index%6])
        fill=color(style.get('fillColor',base));edge=color(style.get('borderColor',base))
        width=style.get('lineWidth',spec['lineWidth'])
        pattern=style.get('lineStyle',0 if spec['lineStyle']=='solid' or filled else source_index%2)
        name=f'ibmSeries{index}'
        commands.extend([f'range {name}=!{slot};',f'set {name} -gm 1;',f'set {name} -c {color(base)};',
                         f'set {name} -w {round(width*500)};',f'set {name} -wp {width};',f'set {name} -d {pattern};',
                         f'layer.plot{slot}.transparency={(1-style.get("opacity",1))*100};',
                         f'set {name} -s {int(style.get("visible",True))};'])
        if filled:
            # Box templates store opacity on Patterns.Above; following the
            # root line alpha (which remains zero) silently cancels that value.
            commands.extend([f'set {name} -pfb {fill};',f'set {name} -pbc {edge};',
                             f'set {name} -pbw {width};',f'set {name} -pbs {pattern};',f'set {name} -paap 0;',f'set {name} -paal {0 if kind=="box" else 1};'])
        if kind in ('scatter','line_symbol'):
            commands.extend([f'set {name} -cse {edge};',f'set {name} -csf {fill};',
                             f'set {name} -k {style.get("symbolKind",source_index%5+1)};',
                             # Interior 1 allows separate fill/edge colors;
                             # solid 0 ignores fill and uses the edge color.
                             f'set {name} -kf {3 if style.get("symbolFill")=="open" else 1};',
                             f'set {name} -kh {style.get("symbolEdgeWidth",15)};',
                             f'set {name} -paas 1;',
                             f'set {name} -z {style.get("symbolSize",spec["symbolSize"])};'])
        if kind in ('line','line_symbol','scatter','stacked_lines','area'):
            commands.append(f'set {name} -q 0;')
        if kind in ('column','bar','stacked_column'):
            commands.append(f'set {name} -vg {style.get("barGap",20)};')
        if kind in ('box','violin'):
            commands.append(f'layer.plot{slot}.boxchart.width={style.get("boxWidth",20)};')
            if kind=='violin':
                commands.append(f'layer.plot{slot}.boxchart.type={6 if style.get("showPoints") else 5};')
            else:
                commands.append(f'layer.plot{slot}.boxchart.type={2 if style.get("showPoints") else 0};')
        if kind=='column' and style.get('showPoints'):
            commands.extend([f'set {name} -k {style.get("symbolKind",2)};',f'set {name} -z {style.get("symbolSize",6)};'])
        if column in err_map:
            err_name=f'ibmErr{index}'
            err_color=color(style.get('errColor',base))
            err_width=style.get('errLineWidth',max(1,width*.75))
            err_dir={'both':0,'plus':1,'minus':2}.get(style.get('errDirection','both'),0)
            is_band=style.get('errStyle')=='band' and kind!='column'
            err_cmds=[f'range {err_name}=!{slot+1};',f'set {err_name} -c {err_color};',f'set {err_name} -w {round(err_width*500)};',f'set {err_name} -erw {err_width};',f'set {err_name} -erdy {err_dir};',f'set {err_name} -erft {1 if is_band else 0};',f'set {err_name} -s {int(style.get("visible",True))};']
            if is_band:
                err_cmds.append(f'layer.plot{slot+1}.transparency={round((1-style.get("errBandOpacity",.25))*100)};')
            else:
                err_cmds.append(f'layer.plot{slot+1}.transparency=0;')
            if style.get('errCapWidth') is not None:
                err_cmds.append(f'set {err_name} -erwc {style["errCapWidth"]};')
            commands.extend(err_cmds)
            slot+=2
        else:
            slot+=1
        # Histogram bin width is set at graph creation. Updating -hbs here can
        # invalidate cached counts after rescale; plot_session rebuilds for it.
    return ' '.join(commands)


def split_y_axes(spec):
    if spec.get('layout',{}).get('mode')=='panels' or spec['kind'] not in ('line','line_symbol','scatter','column'):
        return list(spec['yCols']), []
    style_by_col={s['column']:s for s in spec.get('series',[])}
    left=[c for c in spec['yCols'] if style_by_col.get(c,{}).get('yAxis')!='right']
    right=[c for c in spec['yCols'] if style_by_col.get(c,{}).get('yAxis')=='right']
    if not left and right:
        left,right=right,[]
    return left,right


def coordinate(axis, fraction, spec):
    f = float(fraction)
    if axis == 'y':
        f = 1-f
    if spec.get(axis+'Axis',{}).get('reverse'):
        f = 1-f
    if spec[axis+'Axis']['scale'] == 'log10':
        return f'(10^(log(layer.{axis}.from)+({f})*(log(layer.{axis}.to)-log(layer.{axis}.from))))'
    return f'(layer.{axis}.from+({f})*(layer.{axis}.to-layer.{axis}.from))'


def rich_text(text, style):
    # Text is passed as an API value, never inserted in LabTalk source.
    if style.get('italic'):
        text = r'\i('+text+')'
    if style.get('bold'):
        text = r'\b('+text+')'
    return text


def object_style(name, style, spec, defaults=True):
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]*', name):
        raise ValueError('图形对象名称无效')
    font = style.get('font', spec.get('fontFamily', 'Arial'))
    if font not in ('Arial','Calibri','Helvetica','Times New Roman'):
        raise ValueError('字体无效')
    # Origin's default anchor is auto/left. Keep the centre fixed while export
    # remeasures a rich-text box or the layer-frame factor changes.
    # Centre=5 verified in installed OriginC/System/OC_const.h.
    commands = [f'{name}.attach=2;',f'{name}.anchor=5;',f'{name}.anchorOnTextFrame=1;',f'{name}.font=font({font});']
    if 'size' in style or defaults:
        commands.append(f'{name}.fsize={style.get("size", spec["fontSize"])};')
    commands.extend([f'{name}.color={color(style.get("color", "#000000"))};',f'{name}.show={int(style.get("visible", True))};'])
    if 'rotation' in style:
        commands.append(f'{name}.rotate={style["rotation"]};')
    for axis in ('x','y'):
        if axis in style:
            commands.append(f'{name}.{axis}={coordinate(axis, style[axis], spec)};')
    return ' '.join(commands)


async def position_editor(call,graph,spec,layer=0,panel_number=None,offsets=None,redraw=True):
    if spec['kind']=='bar' and offsets:offsets={exchanged_property(k):-v for k,v in offsets.items()}
    spec=native_spec(spec)
    offsets=offsets or {}
    def location(name,axis,value):return coordinate(axis,value-offsets.get(name+"."+axis,0),spec)
    positions=[]
    for axis,obj in [('x','xb'),('y','yl')]:
        style=spec.get(axis+'TitleStyle',{})
        positions.extend(f'{obj}.{key}={location(obj,key,style[key])};' for key in ('x','y') if key in style)
    if spec.get('showLegend',True):
        positions.extend(f'legend.{axis}={location("legend",axis,spec["legend"+axis.upper()])};' for axis in ('x','y'))
    if spec.get('titleText') and layer==0:
        style={'x':TITLE_X,'y':TITLE_Y,**spec.get('titleStyle',{})}
        positions.extend(f'ibmTitle.{axis}={location("ibmTitle",axis,style[axis])};' for axis in ('x','y'))
    if layer==0:
        for index,note in enumerate(spec.get('annotations',[])):
            if note['kind']=='text' and note['text'].strip():
                positions.extend(f'ibmNote{index}.{axis}={location("ibmNote"+str(index),axis,note[axis])};' for axis in ('x','y'))
    if panel_number is not None and spec['layout']['labels']:
        positions.extend(f'ibmPanel.{axis}={location("ibmPanel",axis,.04)};' for axis in ('x','y'))
    await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {layer+1}; '+('draw -uwi; ' if redraw else '')+' '.join(positions))


async def editor_readback(call,graph,spec):
    bar=spec['kind']=='bar';spec=native_spec(spec)
    rows=[];passed=True;multi=spec['layout']['mode']=='panels'
    for index in range(len(spec['yCols']) if multi else 1):
        positions={}
        for axis,obj in [('x','xb'),('y','yl')]:
            for key in ('x','y'):
                if key in spec[axis+'TitleStyle']:positions[obj+'.'+key]=spec[axis+'TitleStyle'][key]
        if spec['showLegend']:positions.update({'legend.x':spec['legendX'],'legend.y':spec['legendY']})
        if index==0:
            if spec['titleText']:positions.update({'ibmTitle.x':spec['titleStyle'].get('x',TITLE_X),'ibmTitle.y':spec['titleStyle'].get('y',TITLE_Y)})
            for i,note in enumerate(spec['annotations']):
                if note['kind']=='text' and note['text'].strip():positions.update({f'ibmNote{i}.x':note['x'],f'ibmNote{i}.y':note['y']})
        tick_props=[f'layer.{axis}.ticks' for axis in ('x','y')]+[f'layer.{axis}.label.{prop}' for axis in ('x','y') for prop in ('offsetH','offsetV')]
        props=tick_props+['layer.unit','layer.width','layer.height','layer.fixed','layer.factor','xb.fsize','yl.fsize','layer.x.label.pt','layer.y.label.pt','layer.x.from','layer.x.to','layer.y.from','layer.y.to',*positions]
        result=await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {index+1}; '+' '.join(p+'=;' for p in props),capture_log=True)
        values={}
        for line in result.get('message_log',{}).get('lines',[]):
            if '=' in line:
                key,value=line.split('=',1)
                try:values[key.lower()]=float(value)
                except ValueError:pass
        checks=[]
        for prop,target in positions.items():
            axis=prop[-1];value=values.get(prop.lower());lo=values.get('layer.'+axis+'.from');hi=values.get('layer.'+axis+'.to')
            if value is None or lo is None or hi is None or hi==lo or (spec[axis+'Axis']['scale']=='log10' and (value<=0 or lo<=0 or hi<=0)):
                error=1e6;signed=1e6
            else:
                actual=((math.log10(value)-math.log10(lo))/(math.log10(hi)-math.log10(lo))) if spec[axis+'Axis']['scale']=='log10' else (value-lo)/(hi-lo)
                if spec.get(axis+'Axis',{}).get('reverse'):
                    actual=1-actual
                screen=(1-actual) if axis=='y' else actual
                signed=screen-target
                error=abs(signed)
            checks.append({'property':prop,'target':target,'errorFraction':error,'signedError':signed,'passed':error<=.012})
        passed=passed and all(check['passed'] for check in checks)
        rows.append({'layer':index,'properties':values,'positions':checks})
    if bar:
        for row in rows:
            row['properties']={exchanged_property(k):v for k,v in row['properties'].items()}
            for check in row['positions']:
                check['property']=exchanged_property(check['property']);check['target']=1-check['target'];check['signedError']=-check['signedError']
    return {'passed':passed,'layers':rows}


async def apply_editor(call, graph, spec, columns, layer=0, panel_number=None,settle=True,column_names=None):
    spec=native_spec(spec)
    await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {layer+1};')
    commands = [f'layer.color={color(spec.get("background", "#FFFFFF"))};',
                f'layer.x.label.font=font({spec["fontFamily"]}); layer.y.label.font=font({spec["fontFamily"]}); layer.x.label.pt={spec["fontSize"]}; layer.y.label.pt={spec["fontSize"]};']
    opp_vis = 0 if spec.get('openFrame') else 1
    opp_axes = 0 if spec.get('openFrame') else 3
    commands.append(f'layer.showX2={opp_vis}; layer.showY2={opp_vis}; layer.x2.showAxes={opp_axes}; layer.y2.showAxes={opp_axes};')
    positions=[]
    commands.append(series_commands(spec,columns))
    for axis in ('x','y'):
        settings=spec[axis+'Axis']
        commands.append(f'layer.{axis}.type={2 if settings.get("scale")=="log10" else 0};')
    if any(spec[a+'Axis'].get('min') is None or spec[a+'Axis'].get('max') is None for a in ('x','y')):
        commands.append('layer -a;')
    for axis, obj in [('x','xb'),('y','yl')]:
        settings=spec[axis+'Axis']
        # Setting the other auto axis must not undo this axis's manual limits.
        for field, prop in [('min','from'),('max','to'),('step','inc')]:
            if field in settings and settings[field] is not None:
                commands.append(f'layer.{axis}.{prop}={settings[field]};')
        commands.extend([f'layer.{axis}.color={color(settings.get("color", "#000000"))};',
                         f'layer.{axis}.thickness={settings.get("lineWidth",3)};',
                         f'layer.show{axis}={int(settings.get("visible", True))};',
                         f'layer.{axis}.reverse={int(bool(settings.get("reverse")))};',
                         f'layer.{axis}.grid.show={dict(none=0,major=1,both=3)[settings.get("grid","none")]};',
                         f'layer.{axis}.ticks={dict(none=0,out=10,**{"in":5},both=15)[settings.get("ticks","in")]};'])
        breaks=settings.get('breaks') or []
        if breaks:
            commands.append(f'layer.{axis}.breaks.enable=1; layer.{axis}.breaks.count={len(breaks)};')
            for bi,brk in enumerate(breaks,1):
                commands.append(f'layer.{axis}.break{bi}.from={brk["from"]}; layer.{axis}.break{bi}.to={brk["to"]};')
                if brk.get('position') is not None:
                    commands.append(f'layer.{axis}.break{bi}.position={brk["position"]};')
        else:
            commands.append(f'layer.{axis}.breaks.enable=0;')
        if 'minorTicks' in settings:
            commands.append(f'layer.{axis}.minorTicks={settings["minorTicks"]};')
        for field, prop in [('tickSize','pt'),('tickRotation','rotate'),('decimals','decPlaces')]:
            if field in settings:
                commands.append(f'layer.{axis}.label.{prop}={settings[field]};')
        if 'tickOffsetX' in settings:
            commands.append(f'layer.{axis}.label.offsetH={settings["tickOffsetX"]};')
        if 'tickOffsetY' in settings:
            commands.append(f'layer.{axis}.label.offsetV={-settings["tickOffsetY"]};')
        if 'tickColor' in settings:
            commands.append(f'layer.{axis}.label.color={color(settings["tickColor"])};')
        if 'tickFont' in settings:
            commands.append(f'layer.{axis}.label.font=font({settings["tickFont"]});')
        if 'format' in settings:
            commands.append(f'layer.{axis}.label.numFormat={dict(decimal=1,scientific=2,engineering=3)[settings["format"]]};')
        style=spec.get(axis+'TitleStyle',{})
        await call('origin_set_axis',graph_name=graph,layer_index=layer,axis=axis,scale=settings.get('scale','linear'),title=rich_text(spec[axis+'Label'],style),
                   start=settings.get('min'),end=settings.get('max'),step=settings.get('step'))
        commands.append(object_style(obj,{"size":spec['titleSize'],**style},spec))
        positions.extend(f'{obj}.{axis_name}={coordinate(axis_name,style[axis_name],spec)};' for axis_name in ('x','y') if axis_name in style)
    # Apply full text through the native value API. Reorder only legend entries;
    # series and original worksheet order remain unchanged.
    if spec.get('showLegend',True):
        err_map={} if spec['kind'] not in ('line','line_symbol','scatter','column') else {int(k):int(v) for k,v in (spec.get('yErrCols') or {}).items() if v is not None}
        slot_for_col={};cur_slot=1
        for col_id in columns:
            slot_for_col[col_id]=cur_slot
            cur_slot+=2 if col_id in err_map else 1
        order=[c for c in spec.get('legendOrder',[]) if c in columns]+[c for c in columns if c not in spec.get('legendOrder',[])]
        entries=[]
        for column in order:
            style=next((s for s in spec.get('series',[]) if s['column']==column),{})
            if style.get('visible') is False:
                continue
            label=style.get('label')
            if label is None:
                label=column_names[column] if column_names is not None else r'%('+str(slot_for_col[column])+')'
            entries.append(r'\l('+str(slot_for_col[column])+') '+label)
        # The formatting API addresses the first layer; other layers are rebuilt
        # with a native named Legend text object in their own layer.
        legend_text=rich_text('\n'.join(entries),spec.get('legendStyle',{}))
        if layer==0:
            await call('origin_format_legend',graph_name=graph,text=legend_text,font_size=round(spec.get('legendStyle',{}).get('size',spec['fontSize'])),font_family=spec.get('fontFamily','Arial'),show_frame=spec.get('legendFrame',False))
        else:
            await call('origin_add_graph_label',graph_name=graph,layer_index=layer,name='Legend',text=legend_text,font_size=spec['fontSize'])
        commands.append(f'layer -s {layer+1};')
        commands.append(object_style('legend',spec.get('legendStyle',{}),spec))
        commands.append(f'legend.showframe={int(spec.get("legendFrame",False))};')
        positions.append(f'legend.x={coordinate("x",spec["legendX"],spec)}; legend.y={coordinate("y",spec["legendY"],spec)};')
    if spec.get('titleText') and layer==0:
        await call('origin_add_graph_label',graph_name=graph,layer_index=layer,name='ibmTitle',text=rich_text(spec['titleText'],spec.get('titleStyle',{})),font_size=round(spec.get('titleStyle',{}).get('size',spec['titleSize'])))
        commands.append(f'layer -s {layer+1}; '+object_style('ibmTitle',{'x':TITLE_X,'y':TITLE_Y,'size':spec['titleSize'],**spec.get('titleStyle',{})},spec))
        positions.extend(f'ibmTitle.{axis_name}={coordinate(axis_name,{"x":TITLE_X,"y":TITLE_Y,**spec.get("titleStyle",{})}[axis_name],spec)};' for axis_name in ('x','y'))
    for index,note in enumerate(spec.get('annotations',[]) if layer==0 else []):
        name='ibmNote'+str(index)
        style={'x':note['x'],'y':note['y'],**note.get('style',{})}
        if note['kind']=='text':
            if not note['text'].strip():
                continue
            await call('origin_add_graph_label',graph_name=graph,layer_index=layer,name=name,text=rich_text(note['text'],style),font_size=style.get('size',spec['fontSize']))
            commands.append(f'layer -s {layer+1}; '+object_style(name,style,spec))
            positions.extend(f'{name}.{axis_name}={coordinate(axis_name,style[axis_name],spec)};' for axis_name in ('x','y'))
        elif note['kind']=='bracket':
            drop=note.get('drop',0.03)
            bx1,bx2=note['x'],note.get('x2',min(0.95,note['x']+.2))
            by_top=note['y']
            by_bot=min(1.0,by_top+drop)
            x1,x2=coordinate('x',bx1,spec),coordinate('x',bx2,spec)
            yt,yb=coordinate('y',by_top,spec),coordinate('y',by_bot,spec)
            lw=note.get('lineWidth',1.5)
            bc=color(style.get('color','#000000'))
            commands.append(f'draw -n {name}L -l {{{x1},{yb},{x1},{yt}}}; {name}L.color={bc}; {name}L.linewidth={lw};')
            commands.append(f'draw -n {name}T -l {{{x1},{yt},{x2},{yt}}}; {name}T.color={bc}; {name}T.linewidth={lw};')
            commands.append(f'draw -n {name}R -l {{{x2},{yb},{x2},{yt}}}; {name}R.color={bc}; {name}R.linewidth={lw};')
            if note.get('text','').strip():
                mid_x=(bx1+bx2)/2
                lbl_y=max(0.01,by_top-0.025)
                lbl_style={**style,'x':mid_x,'y':lbl_y}
                await call('origin_add_graph_label',graph_name=graph,layer_index=layer,name=name,text=rich_text(note['text'],lbl_style),font_size=lbl_style.get('size',spec['fontSize']))
                commands.append(f'layer -s {layer+1}; '+object_style(name,lbl_style,spec))
                positions.extend(f'{name}.{axis_name}={coordinate(axis_name,lbl_style[axis_name],spec)};' for axis_name in ('x','y'))
        else:
            # draw -l creates an ordinary two-point line; arrow heads and
            # rectangle shape are documented graphic-object properties.
            x1,y1=coordinate('x',note['x'],spec),coordinate('y',note['y'],spec)
            x2,y2=coordinate('x',note.get('x2',note['x']+.15),spec),coordinate('y',note.get('y2',note['y']+.15),spec)
            if note['kind'] in ('rectangle','ellipse'):
                # draw -b is the documented rectangle route. Ellipses use the
                # documented draw -c circle/ellipse route (verified separately).
                if note['kind']=='ellipse':
                    raise ValueError('当前 Origin 桥接未验证椭圆写入，请使用矩形、线条或箭头')
                commands.append(f'draw -n {name} -b; {name}.x1=({x1}); {name}.y1=({y1}); {name}.x3=({x2}); {name}.y3=({y2});')
                commands.append(f'{name}.fillcolor={color(note["fill"] or "#FFFFFF") if note.get("fill") else color("#FFFFFF")}; {name}.transparency={(1-note.get("opacity",1))*100};')
            else:
                commands.append(f'draw -n {name} -lm {{({x1}),({y1}),({x2}),({y2})}};')
                if note['kind']=='arrow':
                    # draw -l creates a reference line whose arrowhead flags are
                    # ignored by some Origin versions. Use an editable native
                    # open-chevron head, preserving a single logical endpoint
                    # pair in the replayable figure spec.
                    end_x,end_y=note.get('x2',note['x']+.15),note.get('y2',note['y']+.15)
                    vx=(end_x-note['x'])*spec['widthCm'];vy=(end_y-note['y'])*spec['heightCm']
                    length=math.hypot(vx,vy)
                    if length>0:
                        ux,uy=vx/length,vy/length;head=min(.30,length*.3);half=head*.45
                        for side in (-1,1):
                            hx=end_x+(-ux*head-side*uy*half)/spec['widthCm'];hy=end_y+(-uy*head+side*ux*half)/spec['heightCm']
                            head_name=name+('A' if side<0 else 'B')
                            commands.append(f'draw -n {head_name} -lm {{({coordinate("x",hx,spec)}),({coordinate("y",hy,spec)}),({x2}),({y2})}}; {head_name}.color={color(style.get("color","#000000"))}; {head_name}.lineWidth={note["lineWidth"]}; {head_name}.show={int(style.get("visible",True))};')
            commands.append(f'{name}.color={color(style.get("color","#000000"))}; {name}.lineWidth={note["lineWidth"]}; {name}.show={int(style.get("visible",True))};')
            commands.append(f'draw -n {name} -u;')
    if layer==0:
        for bi,band in enumerate(spec.get('referenceBands') or []):
            bname=f'ibmRefBand{bi}'
            if band['axis']=='x':
                commands.append(f'draw -n {bname} -b; {bname}.x1=({band["from"]}); {bname}.x3=({band["to"]}); {bname}.y1=layer.y.from; {bname}.y3=layer.y.to;')
            else:
                commands.append(f'draw -n {bname} -b; {bname}.x1=layer.x.from; {bname}.x3=layer.x.to; {bname}.y1=({band["from"]}); {bname}.y3=({band["to"]});')
            bc=color(band.get('color') or '#3B82F6')
            commands.append(f'{bname}.fillcolor={bc}; {bname}.border=0; {bname}.transparency={round((1-band.get("opacity",.18))*100)}; {bname}.behind=1;')
        for ri,rline in enumerate(spec.get('referenceLines') or []):
            rname=f'ibmRefLine{ri}'
            val=rline['value']
            if rline['axis']=='x':
                commands.append(f'draw -n {rname} -l {{{val},layer.y.from,{val},layer.y.to}};')
            else:
                commands.append(f'draw -n {rname} -l {{layer.x.from,{val},layer.x.to,{val}}};')
            rc=color(rline.get('color') or '#666666')
            commands.append(f'{rname}.color={rc}; {rname}.linewidth={rline.get("lineWidth",1.5)}; {rname}.linetype={rline.get("lineStyle",1)};')
            if (rline.get('label') or '').strip():
                lbl_name=f'ibmRefLineLbl{ri}'
                await call('origin_add_graph_label',graph_name=graph,layer_index=layer,name=lbl_name,text=rline['label'].strip(),font_size=max(8,round(spec['fontSize']*0.85)))
                lbl_x=f'({val})' if rline['axis']=='x' else coordinate('x',.92,spec)
                lbl_y=coordinate('y',.06,spec) if rline['axis']=='x' else f'({val})'
                commands.append(f'layer -s {layer+1}; {lbl_name}.attach=2; {lbl_name}.color={rc}; {lbl_name}.x={lbl_x}; {lbl_name}.y={lbl_y};')
    if panel_number is not None and spec.get('layout',{}).get('labels',True):
        await call('origin_add_graph_label',graph_name=graph,layer_index=layer,name='ibmPanel',text='('+chr(97+panel_number)+')',font_size=spec['fontSize'])
        commands.append(f'layer -s {layer+1}; '+object_style('ibmPanel',{'x':.04,'y':.04},spec))
        positions.append(f'ibmPanel.x={coordinate("x",.04,spec)}; ibmPanel.y={coordinate("y",.04,spec)};')
    await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {layer+1}; '+' '.join(commands))
    # Origin measures rich text lazily. Position after the new metrics exist,
    # otherwise a font/text change moves the centre by half the new box size.
    if settle:
        await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {layer+1}; draw -uwi;')
        await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {layer+1}; '+' '.join(positions)+' draw -uwi;')


async def add_panels(call,graph,sheet,spec,column_names=None):
    count=len(spec['yCols']);layout=spec['layout'];columns=min(layout['columns'],count);rows=math.ceil(count/columns)
    await call('origin_run_labtalk',script=f'win -a {graph}; layer -s 1; layer.unit=3; double ibmBaseFactor=layer.factor;')
    err_map={} if spec['kind'] not in ('line','line_symbol','scatter','column') else {int(k):int(v) for k,v in (spec.get('yErrCols') or {}).items() if v is not None}
    plotxy_ids={'line':200,'scatter':201,'line_symbol':202,'column':203}
    for index,column in enumerate(spec['yCols'][1:],1):
        if column in err_map:
            err_col=err_map[column]
            px_id=plotxy_ids[spec['kind']]
            await call('origin_run_labtalk',script=f'win -a {graph}; layadd type:=normal;')
            await call('origin_run_labtalk',script=f'win -a {sheet["book_name"]}; wks.col{err_col+1}.type=3; plotxy iy:=[{sheet["book_name"]}]{sheet["sheet_name"]}!({spec["xCol"]+1},{column+1},{err_col+1}) plot:={px_id} ogl:=[{graph}]{index+1}!; win -a {graph}; layer -s {index+1}; layer -a;')
        else:
            await call('origin_add_inset',graph_name=graph,worksheet=f'[{sheet["book_name"]}]{sheet["sheet_name"]}!',x_col=spec['xCol'],y_cols=[column],plot_type=spec['kind'])
    geometry=[]
    gap=layout['gap'];width=(80-(columns-1)*gap)/columns;height=(76-(rows-1)*gap)/rows
    if width<5 or height<5:
        raise ValueError('面板间距过大，请减少列数或间距')
    for index in range(count):
        saved=next((p for p in layout['panels'] if p['index']==index),None)
        geometry.append(saved or {'index':index,'left':14+(index%columns)*(width+gap),'top':6+(index//columns)*(height+gap),'width':width,'height':height})
    await call('origin_run_labtalk',script=f'win -a {graph}; '+' '.join(f'layer -s {i+1}; layer.unit=1;' for i in range(count)))
    await call('origin_arrange_layers',graph_name=graph,rows=rows,columns=columns,layer_geometries=[{'layer_index':g['index'],**{k:g[k] for k in ('left','top','width','height')}} for g in geometry])
    # Resize-driven scale factors differ between a template layer and layadd.
    # Normalize them to the measured final layer width, keeping frame scaling.
    # This is per-panel geometry, not a universal fixed factor.
    for index in range(count):
        await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {index+1}; layer.unit=3; layer.fixed=0; layer.factor=(ibmBaseFactor*layer.width/{spec["widthCm"]});')
    for index,column in enumerate(spec['yCols']):
        await apply_editor(call,graph,spec,[column],layer=index,panel_number=index,column_names=column_names)
    await call('origin_run_labtalk',script=f'win -a {graph}; doc -uw; pfit2l margin:=tight go:=1; doc -uw;')
    return geometry

def align_axis_titles(frame, ink):
    # Origin reports the axis label anchor before its automatic offset.
    # Only snap to isolated bands of ink matching the reported text size.
    for axis in ('x','y'):
        box=frame['boxes'].get('axis-title:'+axis)
        if not box:continue
        horizontal=axis=='x'
        mask=ink if horizontal else ink.T[::-1]
        h,w=mask.shape
        if horizontal:
            start=frame['top']+frame['height']
            cx=frame['left']+frame['width']*box['x']
            cy=frame['top']+frame['height']*box['y']
            bw,bh=box['width']*frame['width'],box['height']*frame['height']
        else:
            start=1-frame['left']
            cx=frame['top']+frame['height']*box['y']
            cy=1-frame['left']-frame['width']*box['x']
            bw,bh=box['height']*frame['height'],box['width']*frame['width']
        if cy<=start or start>=1:continue
        rows=mask.any(axis=1)
        end=h
        while end>0 and not rows[end-1]:end-=1
        begin=end
        while begin>0 and rows[begin-1]:begin-=1
        if begin<=start*h or not .3*bh*h<=end-begin<=1.5*bh*h:continue
        cols=mask[begin:end].any(axis=0).nonzero()[0]
        if len(cols)==0 or not .45*bw*w<=cols[-1]-cols[0]+1<=1.35*bw*w:continue
        u=float(cols[0]+cols[-1]+1)/(2*w)
        v=(begin+end)/(2*h)
        if abs(u-cx)>.2 or abs(v-cy)>.25:continue
        x,y=(u,v) if horizontal else (1-v,u)
        # Keep the reported anchor in boxes; ink is only where the text is
        # drawn. Drags must move the anchor, otherwise Origin's automatic
        # axis-label offset is added a second time on the first move.
        frame.setdefault('ink',{})['axis-title:'+axis]={'x':(x-frame['left'])/frame['width'],'y':(y-frame['top'])/frame['height']}


async def add_double_y_layer(call,graph,sheet,spec,right_cols,column_names=None):
    """Create Layer 2 with linked X axis and Right Y axis for Double-Y plots."""
    if not right_cols:
        return
    plotxy_ids={'line':200,'scatter':201,'line_symbol':202,'column':203}
    px_id=plotxy_ids.get(spec['kind'],200)
    err_map={int(k):int(v) for k,v in (spec.get('yErrCols') or {}).items() if v is not None}
    await call('origin_run_labtalk',script=f'win -a {graph}; layer -s 1; layer.showY2=0; layer.y2.showAxes=0; layer -n Y;')
    for col in right_cols:
        err_col=err_map.get(col)
        if err_col is not None:
            await call('origin_run_labtalk',script=f'win -a {sheet["book_name"]}; wks.col{err_col+1}.type=3; plotxy iy:=[{sheet["book_name"]}]{sheet["sheet_name"]}!({spec["xCol"]+1},{col+1},{err_col+1}) plot:={px_id} ogl:=[{graph}]2!;')
        else:
            await call('origin_run_labtalk',script=f'plotxy iy:=[{sheet["book_name"]}]{sheet["sheet_name"]}!({spec["xCol"]+1},{col+1}) plot:={px_id} ogl:=[{graph}]2!;')
    y2=spec.get('yAxis2') or {'scale':'linear'}
    cmds=[f'win -a {graph}; layer -s 2;',series_commands(spec,right_cols),
          f'layer.y.type={2 if y2.get("scale")=="log10" else 0};',
          f'layer.y.label.font=font({spec["fontFamily"]}); layer.y.label.pt={spec["fontSize"]};',
          f'layer.y2.color={color(y2.get("color","#000000"))}; layer.y2.thickness={y2.get("lineWidth",3)};',
          f'layer.y.reverse={int(bool(y2.get("reverse")))};',
          f'layer.y2.ticks={dict(none=0,out=10,**{"in":5},both=15)[y2.get("ticks","in")]};',
          'legend.show=0;']
    for field,prop in [('min','from'),('max','to'),('step','inc')]:
        if field in y2 and y2[field] is not None:
            cmds.append(f'layer.y.{prop}={y2[field]};')
    if 'tickSize' in y2:cmds.append(f'layer.y.label.pt={y2["tickSize"]};')
    if 'tickColor' in y2:cmds.append(f'layer.y.label.color={color(y2["tickColor"])};')
    if 'decimals' in y2:cmds.append(f'layer.y.label.decPlaces={y2["decimals"]};')
    breaks=y2.get('breaks') or []
    if breaks:
        cmds.append(f'layer.y.breaks.enable=1; layer.y.breaks.count={len(breaks)};')
        for bi,brk in enumerate(breaks,1):
            cmds.append(f'layer.y.break{bi}.from={brk["from"]}; layer.y.break{bi}.to={brk["to"]};')
            if brk.get('position') is not None:
                cmds.append(f'layer.y.break{bi}.position={brk["position"]};')
    else:
        cmds.append('layer.y.breaks.enable=0;')
    await call('origin_set_axis',graph_name=graph,layer_index=1,axis='y',scale=y2.get('scale','linear'),
               title=rich_text(spec.get('y2Label',''),spec.get('y2TitleStyle',{})),
               start=y2.get('min'),end=y2.get('max'),step=y2.get('step'))
    if not ('min' in y2 or 'max' in y2):
        cmds.append('layer -a;')
    await call('origin_run_labtalk',script=' '.join(cmds))
    if spec.get('showLegend',True):
        left_cols,_=split_y_axes(spec)
        slot_ref={};s1=1
        for c in left_cols:
            slot_ref[c]=f'1.{s1}'
            s1+=2 if c in err_map else 1
        s2=1
        for c in right_cols:
            slot_ref[c]=f'2.{s2}'
            s2+=2 if c in err_map else 1
        all_cols=[*left_cols,*right_cols]
        order=[c for c in spec.get('legendOrder',[]) if c in all_cols]+[c for c in all_cols if c not in spec.get('legendOrder',[])]
        entries=[]
        for col in order:
            st=next((s for s in spec.get('series',[]) if s['column']==col),{})
            if st.get('visible') is False:
                continue
            lbl=st.get('label')
            if lbl is None:
                lbl=column_names[col] if column_names is not None else r'%('+slot_ref[col]+')'
            entries.append(r'\l('+slot_ref[col]+') '+lbl)
        if entries:
            legend_text=rich_text('\n'.join(entries),spec.get('legendStyle',{}))
            await call('origin_format_legend',graph_name=graph,text=legend_text,font_size=round(spec.get('legendStyle',{}).get('size',spec['fontSize'])),font_family=spec.get('fontFamily','Arial'),show_frame=spec.get('legendFrame',False))
            await call('origin_run_labtalk',script=f'win -a {graph}; layer -s 1; '+object_style('legend',spec.get('legendStyle',{}),spec)+f' legend.showframe={int(spec.get("legendFrame",False))}; legend.x={coordinate("x",spec["legendX"],spec)}; legend.y={coordinate("y",spec["legendY"],spec)};')


async def add_inset_layer(call,graph,sheet,spec,left_cols,layer_index=2):
    """Create a floating Inset Zoom layer and optional highlight box on Layer 1."""
    inset=spec.get('inset') or {}
    if not inset.get('enabled') or not left_cols:
        return
    plotxy_ids={'line':200,'scatter':201,'line_symbol':202,'column':203}
    px_id=plotxy_ids.get(spec['kind'],200)
    err_map={int(k):int(v) for k,v in (spec.get('yErrCols') or {}).items() if v is not None}
    await call('origin_run_labtalk',script=f'win -a {graph}; layer -n; layer -s {layer_index}; layer.unit=1; layer.left={inset.get("left",55)}; layer.top={inset.get("top",12)}; layer.width={inset.get("width",36)}; layer.height={inset.get("height",34)}; layer.color={color(spec.get("background","#FFFFFF"))};')
    for col in left_cols:
        err_col=err_map.get(col)
        if err_col is not None:
            await call('origin_run_labtalk',script=f'win -a {sheet["book_name"]}; wks.col{err_col+1}.type=3; plotxy iy:=[{sheet["book_name"]}]{sheet["sheet_name"]}!({spec["xCol"]+1},{col+1},{err_col+1}) plot:={px_id} ogl:=[{graph}]{layer_index}!;')
        else:
            await call('origin_run_labtalk',script=f'plotxy iy:=[{sheet["book_name"]}]{sheet["sheet_name"]}!({spec["xCol"]+1},{col+1}) plot:={px_id} ogl:=[{graph}]{layer_index}!;')
    tick_pt=max(8,round(spec.get('fontSize',14)*0.7))
    cmds=[f'win -a {graph}; layer -s {layer_index};',series_commands(spec,left_cols),
          f'layer.x.label.font=font({spec["fontFamily"]}); layer.y.label.font=font({spec["fontFamily"]}); layer.x.label.pt={tick_pt}; layer.y.label.pt={tick_pt};',
          'layer.x.thickness=1.5; layer.y.thickness=1.5; layer.x2.thickness=1.5; layer.y2.thickness=1.5; layer.x.ticks=5; layer.y.ticks=5; legend.show=0;']
    if inset.get('xMin') is not None:cmds.append(f'layer.x.from={inset["xMin"]};')
    if inset.get('xMax') is not None:cmds.append(f'layer.x.to={inset["xMax"]};')
    if inset.get('yMin') is not None:cmds.append(f'layer.y.from={inset["yMin"]};')
    if inset.get('yMax') is not None:cmds.append(f'layer.y.to={inset["yMax"]};')
    if inset.get('xMin') is None and inset.get('xMax') is None and inset.get('yMin') is None and inset.get('yMax') is None:
        cmds.append('layer -a;')
    if inset.get('showBox',True) and all(inset.get(k) is not None for k in ('xMin','xMax','yMin','yMax')):
        x1,x2,y1,y2=inset['xMin'],inset['xMax'],inset['yMin'],inset['yMax']
        if x1<x2 and y1<y2:
            cmds.append(f'layer -s 1; label -r ibmInsetBox; draw -n ibmInsetBox -r {x1} {y1} {x2} {y2}; ibmInsetBox.bordercolor=color(80,80,80); ibmInsetBox.linewidth=1.5; ibmInsetBox.linetype=1; ibmInsetBox.fill=0;')
    await call('origin_run_labtalk',script=' '.join(cmds))


async def add_curve_fits(call,graph,source_path,output_dir,spec,left_cols,right_cols,panel_mode=False):
    """Compute smooth curve fits in Python and overlay them onto Origin layers."""
    if spec['kind'] not in ('line','line_symbol','scatter'):
        return
    fits=[]
    for idx,s in enumerate(spec.get('series') or []):
        fit=s.get('fit')
        if fit and fit.get('kind') and fit['kind']!='none' and s['column'] in spec['yCols']:
            fits.append((idx,s,fit))
    if not fits:
        return
    import csv as _csv, uuid as _uuid
    from plot_fit import compute_curve_fit
    x_idx=spec['xCol']
    rows=[]
    with open(source_path,'r',encoding='utf-8-sig',newline='') as f:
        reader=_csv.reader(f)
        next(reader,None)
        for row in reader:
            rows.append(row)
    def col_floats(ci):
        out=[]
        for r in rows:
            if ci<len(r) and r[ci].strip()!='':
                try:out.append(float(r[ci]))
                except ValueError:out.append(None)
            else:
                out.append(None)
        return out
    x_vals=col_floats(x_idx)
    computed=[]
    for _,s,fit in fits:
        res=compute_curve_fit(x_vals,col_floats(s['column']),kind=fit['kind'])
        if res:
            computed.append((s,fit,res))
    if not computed:
        return
    fit_csv=output_dir/'fit-curves.csv'
    max_len=max(len(r['x']) for _,_,r in computed)
    headers=[]
    for fi,(s,_,_) in enumerate(computed):
        headers.extend([f'FitX_{fi}',f'FitY_{fi}'])
    with open(fit_csv,'w',encoding='utf-8',newline='') as f:
        w=_csv.writer(f)
        w.writerow(headers)
        for row_i in range(max_len):
            line=[]
            for _,_,r in computed:
                line.append(r['x'][row_i] if row_i<len(r['x']) else '')
                line.append(r['y'][row_i] if row_i<len(r['y']) else '')
            w.writerow(line)
    book_name='iBMFit'+_uuid.uuid4().hex[:8]
    imported=await call('origin_import_file',path=str(fit_csv),book_name=book_name,sheet_name='Fit',dctype='CSV',keep_dc=False)
    fb=imported['worksheet']['book_name'];fs=imported['worksheet']['sheet_name']
    for fi,(s,fit,res) in enumerate(computed):
        target_layer=(spec['yCols'].index(s['column'])+1) if panel_mode else (2 if (right_cols and s['column'] in right_cols) else 1)
        src_idx=spec['yCols'].index(s['column'])
        base_col=s.get('color',PALETTES[spec['palette']][src_idx%6])
        fc=color(fit.get('color') or base_col)
        fw=fit.get('lineWidth',2)
        fls=fit.get('lineStyle',1)
        xc=fi*2+1;yc=fi*2+2
        await call('origin_run_labtalk',script=f'plotxy iy:=[{fb}]{fs}!({xc},{yc}) plot:=200 ogl:=[{graph}]{target_layer}!; win -a {graph}; layer -s {target_layer}; range ibmFit{fi}=!$(layer.count); set ibmFit{fi} -c {fc}; set ibmFit{fi} -w {round(fw*500)}; set ibmFit{fi} -wp {fw}; set ibmFit{fi} -d {fls};')
        if fit.get('showEquation',True):
            lbl_name=f'ibmFitLabel{fi}'
            await call('origin_add_graph_label',graph_name=graph,layer_index=target_layer-1,name=lbl_name,text=res['equation'],font_size=max(8,round(spec['fontSize']*0.85)))
            y_frac=min(0.88,0.12+fi*0.14)
            await call('origin_run_labtalk',script=f'win -a {graph}; layer -s {target_layer}; {lbl_name}.attach=2; {lbl_name}.color={fc}; {lbl_name}.x={coordinate("x",.08,spec)}; {lbl_name}.y={coordinate("y",y_frac,spec)};')


async def native_scene(call,graph,spec,panel_geometry=None,raster=None):
    # Measure layers after export. Object coordinates use axis units, while the
    # layer itself is measured as percentages of the current Origin page.
    layers=[]
    multi=spec['layout']['mode']=='panels'
    native=native_spec(spec)
    for index in range(len(spec['yCols']) if multi else 1):
        names={}
        if spec.get('showLegend'):names['legend']='legend'
        if native.get('xLabel'):names['xb']='axis-title:y' if spec['kind']=='bar' else 'axis-title:x'
        if native.get('yLabel'):names['yl']='axis-title:x' if spec['kind']=='bar' else 'axis-title:y'
        if index==0:
            if spec.get('titleText'):names['ibmTitle']='title'
            for i,note in enumerate(spec.get('annotations',[])):
                if note['kind']=='text' and note['text'].strip():names[f'ibmNote{i}']='note:'+note['id']
        props=['layer.x.from','layer.x.to','layer.y.from','layer.y.to']
        props.extend(f'{name}.{field}' for name in names for field in ('x','y','dx','dy'))
        script=(f'win -o {graph} {{layer -s {index+1}; double ibmSavedUnit=layer.unit; layer.unit=1; '
                'layer.left=; layer.top=; layer.width=; layer.height=; layer.unit=ibmSavedUnit; '
                + ' '.join(prop+'=;' for prop in props)+'};')
        log=await call('origin_run_labtalk',script=script,capture_log=True)
        values={}
        for line in log.get('message_log',{}).get('lines',[]):
            key,_,value=line.partition('=')
            try:number=float(value)
            except ValueError:continue
            if math.isfinite(number):values[key.strip().lower()]=number
        frame={k:values['layer.'+k]/100 for k in ('left','top','width','height') if 'layer.'+k in values}
        if len(frame)!=4 or min(frame['width'],frame['height'])<=0:continue
        frame.update(index=index,boxes={})
        for name,key in names.items():
            coords=[]
            for axis in ('x','y'):
                try:
                    lo,hi=(values[f'layer.{axis}.{suffix}'] for suffix in ('from','to'))
                    pos=values[name.lower()+'.'+axis]
                    size=abs(values[name.lower()+'.d'+axis])
                    if native[axis+'Axis']['scale']=='log10':
                        span=math.log(hi/lo)
                        center=math.log(pos/lo)/span
                        extent=abs(math.log((pos+size/2)/max(lo,pos-size/2))/span)
                    else:
                        center=(pos-lo)/(hi-lo)
                        extent=abs(size/(hi-lo))
                    if native.get(axis+'Axis',{}).get('reverse'):
                        center=1-center
                    if not (-3<center<4 and 0<extent<6):break
                    coords.append((center,extent))
                except (KeyError,ValueError,ZeroDivisionError):break
            if len(coords)!=2:continue
            if spec['kind']=='bar':coords.reverse()
            (x,w),(y,h)=coords
            frame['boxes'][key]={'x':x,'y':1-y,'width':w,'height':h}
        layers.append(frame)
    if raster and len(layers)==1 and not multi and any(k.startswith('axis-title:') for k in layers[0]['boxes']):
        from PIL import Image
        import numpy as np
        with Image.open(raster) as image:
            pixels=np.asarray(image.convert('RGB'),dtype=np.int16)
        background=np.median(pixels[[0,-1],:,:],axis=(0,1)).astype(np.int16)
        align_axis_titles(layers[0],np.any(np.abs(pixels-background)>60,axis=2))
    return {'layers':layers,'panelGeometry':panel_geometry or [],'native':True}
