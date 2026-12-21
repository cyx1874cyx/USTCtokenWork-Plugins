import { Readable } from "node:stream";
import JSZip from "jszip";
import { XMLParser, XMLValidator } from "fast-xml-parser";

// Extract formatting only. Never unpack paths, run Word, retain fields or copy package relationships.
const cap = 8 * 1024 * 1024;
const list = x => x == null ? [] : Array.isArray(x) ? x : [x];
const first = x => list(x)[0];
const val = x => first(x)?.["@w:val"];
const parser = new XMLParser({ ignoreAttributes:false, attributeNamePrefix:"@", parseTagValue:false, processEntities:false });
async function part(zip, path) {
	const entry = zip.file(path);
	if (!entry) throw Error("Word 模板缺少 " + path);
	let size = 0;
	const chunks = [];
	for await (const chunk of Readable.wrap(entry.nodeStream())) {
		size += chunk.length;
		if (size > cap) throw Error("模板 XML 过大，请精简模板");
		chunks.push(chunk);
	}
	const xml = Buffer.concat(chunks).toString("utf8");
	if (/<!DOCTYPE|<!ENTITY|macroEnabled|vbaProject/i.test(xml) || XMLValidator.validate(xml) !== true)
		throw Error("模板含宏或无效 XML");
	return parser.parse(xml);
}

// Only simple, known OOXML formatting elements with literal attributes.
function tags(props, names) {
	return names.split(" ").map(name => {
		const item = first(props?.["w:" + name]);
		if (item == null) return "";
		const attrs = Object.entries(item).filter(([k,v]) => /^@w:[a-zA-Z0-9]+$/.test(k) && !/[<>"&]/.test(v))
			.map(([k,v]) => " " + k.slice(1) + '="' + v + '"').join("");
		return "<w:" + name + attrs + "/>";
	}).join("");
}
const roles = {
	Title:/^(title|标题|文章标题|batitle)$/i, Abstract:/^(abstract|摘要|bdabstract)$/i,
	Heading1:/^(heading1|标题1|head1)$/i, Heading2:/^(heading2|标题2|head2)$/i,
	Heading3:/^(heading3|标题3|head3)$/i, Body:/^(bodytext|正文文本|tamaintext)$/i,
	Caption:/^(caption|题注)$/i, Reference:/^(bibliography|references?|参考文献|endnotebibliography)$/i
};
export async function readJournalTemplate(buffer) {
	if (!buffer?.length || buffer.length > cap) throw Error("请使用 8 MB 以内的 DOCX 模板");
	const zip = await JSZip.loadAsync(buffer);
	if (Object.keys(zip.files).some(name => /vbaProject/i.test(name))) throw Error("不支持含宏模板");
	await part(zip, "[Content_Types].xml");
	const styles = (await part(zip, "word/styles.xml"))["w:styles"];
	const body = (await part(zip, "word/document.xml"))["w:document"]?.["w:body"];
	if (!styles || !body) throw Error("无法识别 Word 模板");
	const all = list(styles["w:style"]).filter(s => s["@w:type"] === "paragraph");
	const normal = all.find(s => s["@w:default"] === "1") ?? all.find(s => s["@w:styleId"] === "Normal");
	const byId = new Map(all.map(s => [s["@w:styleId"], s]));
	const samples = list(body["w:p"]).map(p => {
		const runs = list(p["w:r"]);
		const text = runs.flatMap(r => list(r["w:t"])).map(t => t?.["#text"] ?? t).join("").trim();
		return { text, p:p["w:pPr"], r:runs.find(r=>r["w:t"])?.["w:rPr"] };
	}).filter(s => s.text);
	const find = re => samples.find(s => re.test(s.text));
	const aim = /^A Concise and Informative Title/i.test(samples[0]?.text) && !!find(/^TOC figure/i);
	const examples = aim ? {
		Title:samples[0], Abstract:find(/^Abstract/i), Body:find(/^The results and discussion/i),
		Heading1:find(/^2\. Results/i), Heading2:find(/^2\.1 /), Heading3:find(/^2\.1 /),
		Caption:find(/^Fig\. 1/), Reference:find(/^\[1\]/)
	} : {};
	const defaults = styles["w:docDefaults"];
	const result = [];
	for (const [role, re] of Object.entries(roles)) {
		const sample = examples[role];
		const style = sample ? byId.get(val(sample.p?.["w:pStyle"])) :
			all.find(s => re.test(String(val(s["w:name"]) ?? s["@w:styleId"]).replace(/[\s_-]/g,"")));
		const chain = new Set();
		for (let s=style; s && !chain.has(s) && chain.size<32; s=byId.get(val(s["w:basedOn"]))) chain.add(s);
		const sources = [normal,...[...chain].reverse()];
		const pp = Object.assign({},defaults?.["w:pPrDefault"]?.["w:pPr"],...sources.map(s=>s?.["w:pPr"]),sample?.p);
		const rp = Object.assign({},defaults?.["w:rPrDefault"]?.["w:rPr"],...sources.map(s=>s?.["w:rPr"]),sample?.r);
		const level = Number(role.slice(-1));
		const fonts = Object.assign({}, defaults?.["w:rPrDefault"]?.["w:rPr"]?.["w:rFonts"],
			...sources.map(s=>s?.["w:rPr"]?.["w:rFonts"]), sample?.r?.["w:rFonts"]);
		if (Object.keys(fonts).length) rp["w:rFonts"] = fonts;
		if (level || role==="Title") {
			pp["w:keepNext"] = {};
			rp["w:b"] ??= {};
			if (level) pp["w:outlineLvl"] = {"@w:val":level-1};
		}
		if (aim && role==="Abstract") delete rp["w:b"];
		const p = tags(pp,"keepNext keepLines widowControl spacing ind jc outlineLvl");
		const r = tags(rp,"rFonts b bCs i iCs smallCaps caps color sz szCs u lang");
		result.push('<w:style w:type="paragraph" w:styleId="'+role+'"><w:name w:val="Journal '+role+'"/><w:pPr>'+p+'</w:pPr><w:rPr>'+r+'</w:rPr></w:style>');
	}
	const page = tags(first(body["w:sectPr"]),"pgSz pgMar cols docGrid");
	return { aim, page, styles:result.join("") };
}
