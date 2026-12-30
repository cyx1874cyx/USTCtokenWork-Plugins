"""Multi-panel layout and diagnostics in Matplotlib display coordinates."""
import base64
import io
from itertools import combinations

import numpy as np
from matplotlib.backends.backend_agg import FigureCanvasAgg, RendererAgg
from matplotlib.figure import Figure
from matplotlib.transforms import Bbox


def overlap(a, b, tolerance=1):
    return (min(a.x1,b.x1)-max(a.x0,b.x0)>tolerance and
            min(a.y1,b.y1)-max(a.y0,b.y0)>tolerance)


def quality(fig, ax, objects, groups, spec, columns, prefix="", frame=None):
    """Measure the final Agg artists, not the nominal locations in the spec."""
    renderer = fig.canvas.get_renderer()
    bounds = fig.bbox if frame is None else frame
    issues, boxes = [], []
    def warn(code, key, text):
        issues.append(dict(code=code, target=prefix+key, message=prefix+text))
    names = dict(title="标题",xlabel="X 轴标签",ylabel="Y 轴标签",legend="图例",tag="面板编号")
    texts = list(objects.items())
    for axis, name in [(ax.xaxis,"X"),(ax.yaxis,"Y")]:
        lo,hi=sorted(axis.get_view_interval())
        visible=[label for loc,label in zip(axis.get_majorticklocs(),axis.get_ticklabels())
                 if lo<=loc<=hi]
        for i, tick in enumerate([*visible,axis.get_offset_text()]):
            if tick.get_visible() and tick.get_text():
                key = name+str(i)
                texts.append((key,tick))
                names[key] = name+" 刻度"
    for key, artist in texts:
        rect = artist.get_window_extent(renderer)
        if rect.width<=0 or rect.height<=0:
            continue
        if min(rect.x0-bounds.x0,rect.y0-bounds.y0,bounds.x1-rect.x1,bounds.y1-rect.y1)<-1:
            warn("outside",key,names[key]+" 超出画布或面板")
        for other, box in boxes:
            if overlap(rect,box,2):
                warn("collision",key,names[other]+" 与 "+names[key]+" 重叠")
                break
        boxes.append((key,rect))
    if "legend" in objects:
        box=objects["legend"].get_window_extent(renderer)
        w,h=fig.canvas.get_width_height()
        surface=RendererAgg(w,h,fig.dpi)
        for key, artists in groups.items():
            surface.clear()
            for artist in artists:
                artist.draw(surface)
            pixels=np.asarray(surface.buffer_rgba())
            inside=pixels[max(0,int(h-box.y1)):max(0,int(h-box.y0)),
                          max(0,int(box.x0)):max(0,int(box.x1)),3]
            if np.count_nonzero(inside)>5:
                warn("legend",key,"图例区域与 "+key+" 图形相交，请检查遮挡")
    for s in spec["series"]:
        key=s["id"]
        if s["kind"]=="bar":
            continue
        line=next(artist for artist in groups[key] if hasattr(artist,"get_xydata"))
        xy=line.get_xydata()
        x,y=np.asarray(columns[spec["x"]]),np.asarray(columns[s["y"]])
        if (len(xy)!=len(y) or not np.array_equal(xy[:,0],x) or not np.array_equal(xy[:,1],y)):
            warn("data",key,key+" 绘制点或顺序与源数据不一致")
        if len(xy):
            peak=int(np.argmax(y))
            if not np.array_equal(xy[np.argmax(xy[:,1])], [x[peak],y[peak]]):
                warn("peak",key,key+" 最高点与源数据不一致")
        style={"solid":"-","dashed":"--","dotted":":","dashdot":"-."}[s.get("stroke","solid")]
        expected="None" if s["kind"]=="scatter" else style
        if line.get_linestyle()!=expected or line.get_linewidth()!=s["width"]:
            warn("stroke",key,key+" 线型或线宽与设置不一致")
    return issues


def draw_sheet(layout, columns, fmt, populate, position, fonts, capture=None):
    width,height=layout["width"],layout["height"]
    dpi=min(1400*25.4/width,1600*25.4/height)
    fig=Figure(figsize=(width/25.4,height/25.4),dpi=dpi)
    FigureCanvasAgg(fig)
    panels,issues,reports=[],[],{}
    for n, (p, table) in enumerate(zip(layout["panels"],columns),1):
        prefix=f"p{n}-"
        spec=p["plan"]
        rect=[p["x"]/width,1-(p["y"]+p["h"])/height,p["w"]/width,p["h"]/height]
        frame=Bbox.from_bounds(*rect).transformed(fig.transFigure)
        ax=fig.add_axes(rect)
        groups,objects,analysis=populate(ax,spec,table)
        reports.update({prefix+k:v for k,v in analysis.items()})
        for artist in ax.get_children():
            if artist.get_gid():
                artist.set_gid(prefix+artist.get_gid())
        if p["label"]:
            tag=fig.text(rect[0]+1.5/width,rect[1]+rect[3]-1.5/height,p["label"],
                         weight="bold",fontsize=9,ha="left",va="top",gid=prefix+"tag")
            objects["tag"]=tag
        panels.append((ax,frame,spec,table,groups,objects))
    for (i,a),(j,b) in combinations(enumerate(panels,1),2):
        if overlap(a[1],b[1]):
            issues.append(dict(code="panels",target=f"p{j}",message=f"面板 {i} 与 {j} 的区域重叠"))
    # Measure decorations and reserve the required margins in two passes.
    renderer=fig.canvas.get_renderer()
    for _ in range(2):
        measured=[]
        for ax,frame,_,_,_,objects in panels:
            bb=ax.get_tightbbox(renderer)
            axes=ax.bbox
            pad=dpi*1.5/25.4
            tag=objects.get("tag")
            top=tag.get_window_extent(renderer).height+pad if tag else 0
            inner=Bbox.from_extents(frame.x0+pad+axes.x0-bb.x0,frame.y0+pad+axes.y0-bb.y0,
                                    frame.x1-pad+axes.x1-bb.x1,frame.y1-pad+axes.y1-bb.y1-top)
            measured.append((ax,frame,inner))
        # Coincident grid edges share a plot boundary despite different tick widths.
        for ax,frame,own in measured:
            col=[r for _,other,r in measured if abs(frame.x0-other.x0)<.01 and abs(frame.x1-other.x1)<.01]
            row=[r for _,other,r in measured if abs(frame.y0-other.y0)<.01 and abs(frame.y1-other.y1)<.01]
            inner=Bbox.from_extents(max(b.x0 for b in col),max(b.y0 for b in row),
                                    min(b.x1 for b in col),min(b.y1 for b in row))
            if min(inner.width,inner.height)<dpi*10/25.4:
                raise ValueError("面板过小，请扩大面板或缩小源图字号")
            ax.set_position(inner.transformed(fig.transFigure.inverted()))
    for i,(ax,_,spec,_,_,objects) in enumerate(panels,1):
        try:
            position(fig,ax,spec,objects)
        except ValueError as exc:
            raise ValueError(f"面板 {i} · {exc}") from None
    buf=io.BytesIO()
    if fmt=="preview":
        fig.savefig(buf,format="png",dpi=dpi)
    else:
        fig.canvas.draw()
    for i,(ax,frame,spec,table,groups,objects) in enumerate(panels,1):
        issues.extend(quality(fig,ax,objects,groups,spec,table,f"p{i} · ",frame))
    if capture:
        capture(fig, [(ax, spec, objects) for ax, _, spec, _, _, objects in panels])
    if fmt!="preview":
        options={"pil_kwargs":{"compression":"tiff_lzw"}} if fmt=="tiff" else {}
        fig.savefig(buf,format=fmt,dpi=300,**options)
    axes_boxes=[list(p[0].get_position().bounds) for p in panels]
    fig.clear()
    if buf.tell()>16*1024**2:
        raise ValueError("组图超过 16 MiB，请减少数据点或改用 PNG")
    return dict(base64=base64.b64encode(buf.getvalue()).decode(),analysis=reports,axes=axes_boxes,
                issues=issues,warning="" if fonts else "请检查系统中文字体")
