import { describe, it, expect } from "vitest";
import { approvedLectureDraft, buildLecturePptx, makeLectureSlides } from "./lecture-pptx";
import { createTask, runLectureWorkflow, demoPorts, decideTask } from "./workflow";

const input={topic:"프롬프트 실무 & 검증",audience:"초보 학습자",level:"완전 초보",objective:"명확한 프롬프트 작성",outcome:"업무 지시서",topics:"조건과 출력",exercise:true,notes:""};
const actor={job_role:"CEO",permission_level:"SUPER_ADMIN",account_status:"ACTIVE"};
async function fixture(){
  const task=await runLectureWorkflow(createTask(input,"fixture"),demoPorts);
  const approved=decideTask(task,"APPROVE",actor);
  return {task:approved,version:3,running:false};
}
function unzipStored(bytes:Uint8Array):Map<string,string>{
  const result=new Map<string,string>(),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),dec=new TextDecoder();
  let offset=0;
  while(view.getUint32(offset,true)===0x04034b50){
    const size=view.getUint32(offset+18,true),length=view.getUint16(offset+26,true),extra=view.getUint16(offset+28,true);
    const name=dec.decode(bytes.slice(offset+30,offset+30+length));
    const start=offset+30+length+extra;
    result.set(name,dec.decode(bytes.slice(start,start+size)));
    offset=start+size;
  }
  expect(view.getUint32(offset,true)).toBe(0x02014b50);
  expect(view.getUint32(bytes.length-22,true)).toBe(0x06054b50);
  return result;
}
describe("approved lecture export",()=>{
  it("builds editable slide XML with a widescreen presentation and escaped text",async()=>{
    const snapshot=await fixture();
    const draft=approvedLectureDraft(snapshot,3);
    const entries=unzipStored(buildLecturePptx(draft));
    expect(entries.get("ppt/presentation.xml")).toContain('cx="12192000" cy="6858000"');
    expect(entries.get("ppt/slides/slide1.xml")).toContain("프롬프트 실무 &amp; 검증");
    expect(entries.get("ppt/slides/slide1.xml")).toContain("<p:txBody>");
    expect(entries.get("[Content_Types].xml")).toContain("presentation.main+xml");
    expect(makeLectureSlides(draft).length).toBeGreaterThanOrEqual(9);
    expect(entries.has("ppt/slideMasters/slideMaster1.xml")).toBe(true);
  });
  it("rejects stale, locked, or unapproved versions",async()=>{
    const s=await fixture();
    expect(()=>approvedLectureDraft(s,2)).toThrow("OFFICE_EXPORT_NOT_APPROVED");
    expect(()=>approvedLectureDraft({...s,running:true},3)).toThrow("OFFICE_EXPORT_NOT_APPROVED");
    expect(()=>approvedLectureDraft({...s,task:{...s.task,status:"READY_FOR_APPROVAL"}},3)).toThrow("OFFICE_EXPORT_NOT_APPROVED");
  });
  it("rejects invalid lecture time",async()=>{
    const d=approvedLectureDraft(await fixture(),3);
    expect(()=>buildLecturePptx({...d,agenda:[{minutes:59,title:"실습",detail:"내용"}]})).toThrow("OFFICE_INVALID_LECTURE_DECK");
  });
  it("preserves long details across pages without silent truncation",async()=>{
    const d=approvedLectureDraft(await fixture(),3);
    const detail="한글".repeat(500);
    const slides=makeLectureSlides({...d,agenda:[{minutes:60,title:"전체 강의",detail}]});
    expect(slides.filter(x=>x.section.startsWith("강의 진행")).flatMap(x=>x.lines).join("")).toBe(detail);
  });
});
