import type { Draft } from "./workflow";
import { checkDraft } from "./workflow";
import type { Snapshot } from "./task-store";

// Dependency-free Office Open XML export. No API, network, or disk access.
const encoder=new TextEncoder();
const ns="http://schemas.openxmlformats.org";
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const esc=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const rel=(id:string,type:string,target:string)=>'<Relationship Id="'+id+'" Type="'+ns+'/officeDocument/2006/relationships/'+type+'" Target="'+target+'"/>';
const rels=(body:string)=>xml+'<Relationships xmlns="'+ns+'/package/2006/relationships">'+body+'</Relationships>';
const rootAttrs=' xmlns:a="'+ns+'/drawingml/2006/main" xmlns:r="'+ns+'/officeDocument/2006/relationships" xmlns:p="'+ns+'/presentationml/2006/main"';
const group='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const emu=(n:number)=>Math.round(n*914400);
type Slide={section:string;title:string;lines:string[]};
function wrap(text:string,width=42):string[]{
  return text.split(/\r?\n/).flatMap(line=>{
    const units=Array.from(line);
    if(!units.length)return [""];
    const rows:string[]=[];
    while(units.length)rows.push(units.splice(0,width).join(""));
    return rows;
  });
}
function addPages(slides:Slide[],section:string,title:string,body:string){
  const lines=wrap(body);
  const count=Math.max(1,Math.ceil(lines.length/9));
  for(let i=0;i<count;i++)slides.push({section,title:title+(count>1?" ("+(i+1)+"/"+count+")":""),lines:lines.slice(i*9,(i+1)*9)});
}
export function makeLectureSlides(draft:Draft):Slide[]{
  if(checkDraft({exercise:false,topic:"",audience:"",level:"",objective:"",outcome:"",topics:"",notes:""},draft).length)throw Error("OFFICE_INVALID_LECTURE_DECK");
  const slides:Slide[]=[];
  const fields=[draft.title,draft.audience,draft.objective,draft.outcome,draft.exercise,draft.tools,draft.deliverable,draft.wrapUp,draft.cautions,...draft.agenda.flatMap(a=>[a.title,a.detail])];
  if(fields.some(t=>t.length>4000)||draft.title.length>160||draft.agenda.some(a=>a.title.length>160))throw Error("OFFICE_DECK_SIZE_LIMIT");
  addPages(slides,"강의 개요",draft.title,"대상: "+draft.audience+"\n목표: "+draft.objective+"\n학습 결과: "+draft.outcome);
  let elapsed=0;
  for(const a of draft.agenda){
    const label=String(elapsed).padStart(2,"0")+"–"+String(elapsed+a.minutes).padStart(2,"0")+"분";
    elapsed+=a.minutes;
    addPages(slides,"강의 진행 · "+label,a.title,a.detail);
  }
  addPages(slides,"실습","함께 실습하기",draft.exercise+"\n사용 도구: "+draft.tools+"\n완성할 결과물: "+draft.deliverable);
  addPages(slides,"정리","핵심 정리 및 주의사항",draft.wrapUp+"\n"+draft.cautions);
  if(slides.length>120)throw Error("OFFICE_DECK_SIZE_LIMIT");
  return slides;
}
function shape(id:number,x:number,y:number,w:number,h:number,lines:string[],size:number,color:string,bold=false):string{
  const paragraphs=lines.map(line=>'<a:p><a:pPr marL="0" indent="0"><a:lnSpc><a:spcPct val="115000"/></a:lnSpc></a:pPr><a:r><a:rPr lang="ko-KR" sz="'+Math.round(size*100)+'" b="'+(bold?1:0)+'"><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="맑은 고딕"/></a:rPr><a:t xml:space="preserve">'+esc(line)+'</a:t></a:r></a:p>').join("");
  return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="Text '+id+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" wrap="none"/><a:lstStyle/>'+paragraphs+'</p:txBody></p:sp>';
}
function rect(id:number,x:number,y:number,w:number,h:number,color:string){
  return '<p:sp><p:nvSpPr><p:cNvPr id="'+id+'" name="Panel '+id+'"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>';
}
function slideXml(s:Slide,i:number,total:number){
  const titleSize=Array.from(s.title).length>52?22:30;
  const titleLines=wrap(s.title,titleSize===30?26:36);
  if(titleLines.length>5)throw Error("OFFICE_DECK_TITLE_LIMIT");
  const titleH=titleLines.length*titleSize*1.15/72+0.12;
  return xml+'<p:sld'+rootAttrs+'><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="0D1727"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>'+group+
    rect(2,0,0,13.333,0.08,"66DBEC")+rect(3,0.52,0.52,0.08,0.35,"66DBEC")+
    shape(4,0.75,0.48,11.7,0.4,[s.section+"  /  AI LEADERS"],12,"66DBEC",true)+
    shape(5,0.72,1.03,11.9,titleH,titleLines,titleSize,"F0F6FC",true)+
    rect(6,0.72,3.0,11.9,0.025,"405971")+
    shape(7,0.75,3.23,11.8,3.42,s.lines,19,"D7E3EF")+
    shape(8,0.75,7.04,11.8,0.3,["PIXEL AI OFFICE  ·  강의 자료 초안  /  "+String(i+1).padStart(2,"0")+" / "+total],10,"8CA9C0")+
    '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
}
function crc32(bytes:Uint8Array){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function zip(files:Record<string,string>):Uint8Array{
  const chunks:Uint8Array[]=[],central:Uint8Array[]=[];
  let offset=0,centralSize=0;
  for(const [name,value] of Object.entries(files)){
    const n=encoder.encode(name),data=encoder.encode(value),crc=crc32(data);
    const local=new Uint8Array(30+n.length),l=new DataView(local.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);
    const entry=new Uint8Array(46+n.length),e=new DataView(entry.buffer);
    e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(8,0x800,true);e.setUint32(16,crc,true);e.setUint32(20,data.length,true);e.setUint32(24,data.length,true);e.setUint16(28,n.length,true);e.setUint32(42,offset,true);entry.set(n,46);
    chunks.push(local,data);central.push(entry);offset+=local.length+data.length;centralSize+=entry.length;
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
  const output=new Uint8Array(offset+centralSize+22);let cursor=0;
  for(const chunk of [...chunks,...central,end]){output.set(chunk,cursor);cursor+=chunk.length;}
  return output;
}
export function buildLecturePptx(draft:Draft):Uint8Array{
  const slides=makeLectureSlides(draft);
  const count=slides.length;
  const over=(part:string,type:string)=>'<Override PartName="/'+part+'" ContentType="application/vnd.openxmlformats-officedocument.presentationml.'+type+'+xml"/>';
  const files:Record<string,string>={
    "[Content_Types].xml":xml+'<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+over("ppt/presentation.xml","presentation.main")+over("ppt/slideMasters/slideMaster1.xml","slideMaster")+over("ppt/slideLayouts/slideLayout1.xml","slideLayout")+'<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'+slides.map((_,i)=>over("ppt/slides/slide"+(i+1)+".xml","slide")).join("")+'</Types>',
    "_rels/.rels":rels(rel("rId1","officeDocument","ppt/presentation.xml")),
    "ppt/presentation.xml":xml+'<p:presentation'+rootAttrs+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join("")+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
    "ppt/_rels/presentation.xml.rels":rels(rel("rId1","slideMaster","slideMasters/slideMaster1.xml")+slides.map((_,i)=>rel("rId"+(i+2),"slide","slides/slide"+(i+1)+".xml")).join("")),
    "ppt/slideMasters/slideMaster1.xml":xml+'<p:sldMaster'+rootAttrs+'><p:cSld><p:spTree>'+group+'</p:spTree></p:cSld><p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>',
    "ppt/slideMasters/_rels/slideMaster1.xml.rels":rels(rel("rId1","slideLayout","../slideLayouts/slideLayout1.xml")+rel("rId2","theme","../theme/theme1.xml")),
    "ppt/slideLayouts/slideLayout1.xml":xml+'<p:sldLayout'+rootAttrs+' type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>'+group+'</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>',
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels":rels(rel("rId1","slideMaster","../slideMasters/slideMaster1.xml")),
    "ppt/theme/theme1.xml":xml+'<a:theme xmlns:a="'+ns+'/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="Office">'+[["dk1","0D1727"],["lt1","FFFFFF"],["dk2","20354B"],["lt2","E4EEF4"],["accent1","66DBEC"],["accent2","B7A5F1"],["accent3","E9C27E"],["accent4","65D6C3"],["accent5","86ADFF"],["accent6","F39D9C"],["hlink","66DBEC"],["folHlink","B7A5F1"]].map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join("")+'</a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface="맑은 고딕"/><a:cs typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface="맑은 고딕"/><a:cs typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>'+Array(3).fill('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>').join("")+'</a:fillStyleLst><a:lnStyleLst>'+Array(3).fill('<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>').join("")+'</a:lnStyleLst><a:effectStyleLst>'+Array(3).fill('<a:effectStyle><a:effectLst/></a:effectStyle>').join("")+'</a:effectStyleLst><a:bgFillStyleLst>'+Array(3).fill('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>').join("")+'</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>'
  };
  slides.forEach((s,i)=>{files["ppt/slides/slide"+(i+1)+".xml"]=slideXml(s,i,count);files["ppt/slides/_rels/slide"+(i+1)+".xml.rels"]=rels(rel("rId1","slideLayout","../slideLayouts/slideLayout1.xml"));});
  return zip(files);
}
// Export only the exact approved version of an actual server-owned task.
export function approvedLectureDraft(snapshot:Snapshot,version:number):Draft{
  const task=snapshot.task,last=task.attempts.at(-1);
  if(snapshot.running||snapshot.version!==version||task.status!=="APPROVED"||!last||last.cycle!==task.cycle||!last.review.passed||last.checks.length||checkDraft(task.input,last.draft).length)throw Error("OFFICE_EXPORT_NOT_APPROVED");
  return last.draft;
}
