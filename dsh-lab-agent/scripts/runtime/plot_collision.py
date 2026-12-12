"""Validate text in the actual Origin PDF, including glyphs outside the page."""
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
    return text_boxes(path)
