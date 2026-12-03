import Link from "next/link";
import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/profile";
import { isRepresentative } from "@/features/office/workflow";
import { approvedLectureDraft } from "@/features/office/lecture-pptx";
import { readOfficeTrial,readOfficeCollaboration,prepareOfficeCollaboration,advanceOfficeCollaboration,trialStorageEnabled } from "@/features/office/trial-service";
import { marketingText,nextCollaborationOperation,type Collaboration } from "@/features/office/collaboration";
export const dynamic="force-dynamic";
const path="/office/tasks/trial/collaboration";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeId=(x:unknown)=>typeof x==="string"&&uuid.test(x)?x.toLowerCase():"";
function safeVersion(x:unknown){if(typeof x!=="string"||!/^\d{1,16}$/.test(x))return 0;const n=Number(x);return Number.isSafeInteger(n)&&n>0?n:0;}
function url(id:string,version:number,notice=""){const q=new URLSearchParams({task:id,version:String(version)});if(notice)q.set("notice",notice);return path+"?"+q.toString();}
const panel="rounded-2xl border border-white/10 bg-[#111a29] p-4 md:p-6";
const button="inline-block rounded-lg border border-[#69d9ef]/40 px-4 py-3 text-sm font-medium text-[#69d9ef] hover:bg-[#69d9ef]/10";
const stages=["PPT 생성 기록","대표 디자인 승인","홍보 초안 작성","대표 홍보 초안 승인"];
export default async function CollaborationPage({searchParams}:{searchParams:Promise<{task?:string|string[];version?:string|string[];notice?:string|string[]}>}){
  const profile=await requireActiveProfile();
  if(!isRepresentative(profile))redirect("/home");
  async function submit(data:FormData){
    "use server";
    const id=safeId(data.get("task")),version=safeVersion(data.get("version")),op=data.get("operation");
    if(!id||!version)redirect("/office/tasks/trial");
    let ok=false;
    try{
      if(op==="PREPARE_DESIGN")await prepareOfficeCollaboration(id,version);
      else await advanceOfficeCollaboration(id,version,data.get("expected"),op,data.get("confirmed"));
      ok=true;
    }catch{/* No raw provider or database error in URL. */}
    redirect(url(id,version,ok?"saved":"failed"));
  }
  const q=await searchParams,id=safeId(q.task),version=safeVersion(q.version);
  const enabled=trialStorageEnabled();
  let record:Collaboration|null=null;
  let title="",ready=false;
  if(enabled&&id&&version){
    try{
      const source=await readOfficeTrial(id);
      title=approvedLectureDraft(source,version).title;
      record=await readOfficeCollaboration(id,version);ready=true;
    }catch{/* Missing or inaccessible source fails closed. */}
  }
  const next=record?nextCollaborationOperation(record):null;
  const op=record?next:"PREPARE_DESIGN";
  const actionLabel=op==="PREPARE_DESIGN"?"4F · PPT 파일 생성":op==="APPROVE_DESIGN"?"PPT 검토 및 승인":op==="PREPARE_MARKETING"?"5F · 홍보 초안 생성":op==="APPROVE_MARKETING"?"홍보 초안 승인":"";
  return <main className="mx-auto max-w-[1200px] space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs tracking-widest text-[#69d9ef]">CROSS-DEPARTMENT / VERIFIED ARTIFACTS</p><h1 className="mt-2 text-2xl font-semibold">부서 간 협업 관제</h1><p className="mt-2 text-sm text-[#9aaec4]">3F 강의기획 → 4F 디자인 → 5F 마케팅 · 대표 승인 기반</p></div><Link href={id?"/office/tasks/trial?task="+encodeURIComponent(id):"/office/tasks/trial"} className={button}>강의기획으로</Link></header>
    {!enabled?<section className={panel}><p className="text-sm text-[#e9c27e]">운영 저장 기능 비활성화 · 협업 기록을 생성하거나 조회하지 않습니다.</p></section>:!ready?<section className={panel}><p role="alert" className="text-sm text-[#e9c27e]">정확한 승인 강의안 버전 또는 협업 기록을 확인하지 못했습니다. 강의기획 화면에서 다시 열어 주세요.</p></section>:<>
      <section className={panel}><h2 className="break-words text-xl font-semibold">{title}</h2><p className="mt-2 text-xs text-[#9aaec4]">강의안 승인 버전 {version} · 협업 버전 {record?.version??0}</p><div className="mt-4 grid gap-2 sm:grid-cols-4">{stages.map((label,i)=><div key={label} className={"rounded-lg border p-3 text-sm "+((record?.version??0)>i?"border-[#69d9ef]/40 bg-[#17364a] text-[#b6f2ff]":"border-white/10 text-[#9aaec4]")}><p className="text-xs">{(record?.version??0)>i?"기록 완료":"미완료"}</p><p className="mt-1 font-medium">{label}</p></div>)}</div></section>
      {q.notice==="failed"&&<p role="alert" className="rounded-lg border border-[#e9c27e]/30 p-3 text-sm text-[#e9c27e]">처리 결과를 확인하지 못했습니다. 현재 버전과 파일 기록을 다시 확인하세요. 자동 재실행하지 않습니다.</p>}
      {record&&<section className={panel+" space-y-3"}><h2 className="font-semibold">4F-03 · 디자인 결과물</h2><p className="text-sm">편집 가능한 PPTX · {record.slide_count}장 · {record.design_bytes.toLocaleString("ko-KR")} bytes</p><p className="break-all font-mono text-xs text-[#9aaec4]">SHA-256: {record.design_sha256}</p><a href={path+"/pptx?task="+encodeURIComponent(id)+"&version="+version} className={button}>동일 파일 검증 후 다운로드</a><p className="text-xs leading-5 text-[#9aaec4]">파일 원본을 별도 저장하는 대신 승인된 강의안으로 다시 생성하고 지문을 검증합니다. 파일이 달라지면 다운로드와 다음 승인 단계가 중단됩니다.</p></section>}
      {record?.marketing&&<section className={panel+" space-y-3"}><h2 className="font-semibold">5F-03 · 홍보 콘텐츠 초안</h2><p className="text-xs text-[#9aaec4]">승인 강의안의 확인된 정보만 사용하는 규칙 기반 초안 · 외부 게시 미실행</p><pre className="whitespace-pre-wrap break-words rounded-lg bg-[#0b1422] p-4 font-sans text-sm leading-7">{marketingText(record.marketing)}</pre></section>}
      {op&&<form action={submit} className={panel+" space-y-3"}><input type="hidden" name="task" value={id}/><input type="hidden" name="version" value={version}/><input type="hidden" name="expected" value={record?.version??0}/><input type="hidden" name="operation" value={op}/>{op.startsWith("APPROVE")&&<label className="flex items-start gap-2 text-sm"><input required type="checkbox" name="confirmed" value="yes"/> 이 버전의 결과물을 확인했고 내부 사용 승인을 기록합니다. 외부 발송·게시는 승인하지 않습니다.</label>}<button type="submit" className={button}>{actionLabel}</button><p className="text-xs text-[#9aaec4]">추가 모델 호출 없음 · 실제 게시 또는 결제 없음</p></form>}
      {record?.stage==="MARKETING_APPROVED"&&<section className={panel}><p className="font-semibold text-[#69d9ef]">내부 협업 승인 완료</p><p className="mt-2 text-xs text-[#9aaec4]">외부 발송·게시 권한은 이 승인에 포함되지 않습니다.</p></section>}
    </>}
  </main>;
}
