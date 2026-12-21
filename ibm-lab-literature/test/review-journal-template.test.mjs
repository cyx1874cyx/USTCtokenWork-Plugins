import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { XMLValidator } from "fast-xml-parser";
import { readJournalTemplate } from "../lib/review/journal-template.js";
import { reviewExportMethods } from "../lib/review/export.js";

function fixture(aim=false) {
	const z=new JSZip();
	z.file("[Content_Types].xml","<Types/>");
	z.file("word/styles.xml",'<w:styles><w:style w:type="paragraph" w:styleId="3"><w:name w:val="heading 3"/><w:rPr><w:sz w:val="39"/></w:rPr></w:style></w:styles>');
	const sample=aim?'<w:p><w:r><w:rPr><w:sz w:val="28"/></w:rPr><w:t>A Concise and Informative Title</w:t></w:r></w:p><w:p><w:r><w:t>TOC figure</w:t></w:r></w:p>':"";
	z.file("word/document.xml",'<w:document><w:body>'+sample+'<w:p><w:r><w:t>PRIVATE</w:t></w:r></w:p><w:sectPr><w:pgMar w:left="1337"/><w:headerReference r:id="x"/></w:sectPr></w:body></w:document>');
	return z;
}
test("template DOCX carries page and style settings but no sample content or external parts",async()=>{
	const doc={title:"Title",sections:[{depth:3,title:"Section",blocks:[{text:"Sample [1]",hasInlineCitations:true}]}],bibliography:[{number:1,title:"Paper",authors:["Smith, John"]}],frontMatter:{abstract:{text:"Summary"}}};
	for(const aim of [true,false]){
		const template=await fixture(aim).generateAsync({type:"base64"});
		const zip=await JSZip.loadAsync(await reviewExportMethods._reviewRenderExport("docx",doc,template));
		const xml=await zip.file("word/document.xml").async("string");
		const styles=await zip.file("word/styles.xml").async("string");
		assert.equal(XMLValidator.validate(xml),true);
		assert.equal(XMLValidator.validate(styles),true);
		assert.match(xml,/w:left="1337"/);
		assert.match(xml,/Heading3/);
		assert.match(styles,aim?/w:val="28"/:/w:val="39"/);
		assert.doesNotMatch(xml,/PRIVATE|headerReference|TOC figure|本节引用|全文版本/);
		assert.match(xml,aim?/J\. Smith/:/Smith, John/);
		assert.equal(xml.includes("superscript"),!aim);
	}
});
test("journal export keeps section-only citations with their section and avoids repeating inline citations",async()=>{
	const doc={title:"Study",sections:[
		{title:"First",blocks:[{text:"Evidence"}],citations:[1,2]},
		{title:"Second",blocks:[{text:"Inline [3]",hasInlineCitations:true}],hasInlineCitations:true,citations:[3]}
	],bibliography:[1,2,3].map(number=>({number,title:"Publication"}))};
	for(const aim of [true,false]){
		const template=await fixture(aim).generateAsync({type:"base64"});
		const zip=await JSZip.loadAsync(await reviewExportMethods._reviewRenderExport("docx",doc,template));
		const xml=await zip.file("word/document.xml").async("string");
		assert.equal(xml.replace(/<[^>]+>/g,"").split("References")[0].trim(),"StudyFirstEvidence[1][2]SecondInline [3]");
	}
});

test("template default fonts survive per-script paragraph overrides", async () => {
	const zip = fixture();
	zip.file("word/styles.xml", `<w:styles>
		<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:eastAsia="KaiTi"/></w:rPr></w:rPrDefault></w:docDefaults>
		<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:rFonts w:ascii="Arial"/></w:rPr></w:style>
	</w:styles>`);
	const {styles} = await readJournalTemplate(await zip.generateAsync({type:"nodebuffer"}));
	const chunks = styles.split("</w:style>");
	assert.match(chunks.find(s => s.includes('w:styleId="Body"')), /w:ascii="Georgia" w:eastAsia="KaiTi"/);
	assert.match(chunks.find(s => s.includes('w:styleId="Title"')), /w:ascii="Arial" w:eastAsia="KaiTi"/);
});

test("invalid or macro-enabled templates fail closed",async()=>{
	const z=fixture();
	z.file("word/vbaProject.bin","ignored");
	await assert.rejects(readJournalTemplate(await z.generateAsync({type:"nodebuffer"})),/宏/);
	await assert.rejects(readJournalTemplate(Buffer.from("invalid")));
});
