"""Validate text in the actual Origin PDF, including glyphs outside the page."""
import csv
import math
import re


def check_spans(spans, width, height, expected_titles=()):
    titles=[''.join(str(t or '').split()) for t in expected_titles]
    boxes=[];unknown=[];conflicts=[];clipped=[]
    for span in spans:
        if span.get('type')==3 or not span.get('opacity',1):
            continue
        text=''.join(chr(c[0]) for c in span['chars']).strip()
        if not text:continue
        box=list(span['bbox'])
        if len(box)!=4 or not all(math.isfinite(x) for x in box) or box[0]>=box[2] or box[1]>=box[3]:
            unknown.append('invalid text bounds')
            continue
        key=''.join(text.split())
        vertical=abs(span['dir'][1])>.5
        axis=int(vertical)
        if key in titles:
            kind='title'
            if titles.count(key)==1:axis=titles.index(key)
        elif re.match(r'^[+−–.\d-]',text):
            kind='tick'
        else:
            kind='text'
        row={'kind':kind,'axis':axis,'text':text,'box':box}
        boxes.append(row)
        if box[0]<-1 or box[1]<-1 or box[2]>width+1 or box[3]>height+1:clipped.append(row)
    for axis,title in enumerate(titles):
        if title and not any(b['kind']=='title' and b['axis']==axis for b in boxes):
            unknown.append('missing axis title '+str(axis))
    # Superscripts in scientific notation are separate spans. Only compare
    # numbers on the same baseline or aligned in the same vertical column.
    ticks=sorted((b for b in boxes if b['kind']=='tick'),key=lambda item:item['box'][0])
    for i,first in enumerate(ticks):
        a=first['box']
        for j in range(i+1,len(ticks)):
            second=ticks[j]
            b=second['box']
            if b[0]>=a[2]:break
            dx=min(a[2],b[2])-max(a[0],b[0])
            dy=min(a[3],b[3])-max(a[1],b[1])
            if dx<=1 or dy<=1 or a==b:continue
            same_row=abs(a[3]-b[3])<.2*min(a[3]-a[1],b[3]-b[1])
            same_col=abs(a[2]-b[2])<1 and abs(a[3]-b[3])>2
            if same_row or same_col:
                conflicts.append({'kind':'ticks','pair':[first['text'],second['text']]})
                break
    for title in (b for b in boxes if b['kind']=='title'):
        for tick in (b for b in boxes if b['kind']=='tick'):
            a,b=title['box'],tick['box']
            overlap=[max(a[0],b[0]),max(a[1],b[1]),min(a[2],b[2]),min(a[3],b[3])]
            if overlap[2]-overlap[0]>1 and overlap[3]-overlap[1]>1:
                conflicts.append({'titleAxis':title['axis'],'tick':tick['text'],'overlap':overlap})
    return {'method':'pdf-text-trace','status':'detected' if conflicts or clipped else 'unverified' if unknown or not boxes else 'clear',
            'boxes':boxes,'conflicts':conflicts,'clipped':clipped,'unverified':unknown}


def text_boxes(path,expected_titles=()):
    import pymupdf
    with pymupdf.open(path) as document:
        if len(document)!=1:raise ValueError('Expected one Origin PDF page')
        page=document[0]
        return check_spans(page.get_texttrace(),page.cropbox.width,page.cropbox.height,expected_titles)


def page_text_bounds(path):
    bounds=text_boxes(path)
    # Page fitting fixes clipping. Tick crowding needs a fresh tick layout.
    if bounds['conflicts'] and not bounds['clipped']:
        bounds['status']='unverified' if bounds['unverified'] else 'clear'
        bounds['conflicts']=[]
    return bounds


def check_legend(source,spec,scene,report):
    """Check point and segment intersections with the measured legend in layer coordinates."""
    if not spec.get('showLegend') or spec['kind'] not in ('line','scatter','line_symbol') or spec['layout']['mode']!='single':return
    layers=scene.get('layers',[])
    box=layers[0].get('boxes',{}).get('legend') if layers else None
    axes=[spec['xAxis'],spec['yAxis']]
    if not box or not all('min' in a and 'max' in a for a in axes):return
    def coordinate(value,axis):
        lo,hi=axis['min'],axis['max']
        if axis['scale']=='log10':
            value,lo,hi=map(math.log10,(value,lo,hi))
        return (value-lo)/(hi-lo)
    w,h=box['width']/2,box['height']/2
    if w>=.5 or h>=.5:return
    corners=[(x,y) for x in (w+.04,.96-w) for y in (h+.04,.96-h)]
    candidates=[(box['x'],box['y'])]+corners
    def crosses(a,b,cx,cy):
        start,end=0.,1.
        for v,u,center,radius in zip(a,b,(cx,cy),(w,h)):
            if u==v:
                if abs(v-center)>radius:return False
            else:
                lo,hi=sorted(((center-radius-v)/(u-v),(center+radius-v)/(u-v)))
                start,end=max(start,lo),min(end,hi)
                if start>end:return False
        return True
    hidden={row['column'] for row in spec.get('series',[]) if row.get('visible') is False}
    prev={};available=set(range(len(candidates)))
    with open(source,encoding='utf-8-sig',newline='') as stream:
        rows=csv.reader(stream);next(rows,None)
        for row in rows:
            for col in spec['yCols']:
                if col in hidden:continue
                try:
                    point=(coordinate(float(row[spec['xCol']]),axes[0]),1-coordinate(float(row[col]),axes[1]))
                    if not all(math.isfinite(v) for v in point):raise ValueError()
                except (IndexError,ValueError,ZeroDivisionError):
                    prev.pop(col,None);continue
                last=prev.get(col,point) if spec['kind']!='scatter' else point
                prev[col]=point
                available={i for i in available if not crosses(last,point,*candidates[i])}
            if not available:break
    if 0 not in available:
        report['legendOverlap']=True
        if available and w<.46 and h<.46:
            x,y=candidates[min(available)]
            report['legendSuggestion']={'legendX':x,'legendY':y}
