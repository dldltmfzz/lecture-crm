"use client";
import { useActionState,useState } from "react";
import Link from "next/link";
import { submitOfficeIntake,type IntakeState } from "./assistant-actions";

const field="mt-1 block w-full rounded-lg border border-[#456078]/60 bg-[#0b1422] px-3 py-2.5 text-sm text-white focus-visible:outline-2 focus-visible:outline-[#69d9ef]";
const initial:IntakeState={kind:"idle"};
const levels=["완전 초보","기초 사용자","실무 활용자","고급 사용자"];
export function OfficeIntakeForm({requestId,enabled}:{requestId:string;enabled:boolean}){
  // Keep the original ID and form contents across an uncertain response.
  // A retry with the same ID is subject to the existing DB idempotency check.
  const [id]=useState(requestId);
  const [fields,setFields]=useState({topic:"",audience:"",level:levels[0],objective:"",outcome:"",topics:"",notes:""});
  const [exercise,setExercise]=useState(true);
  const [confirmed,setConfirmed]=useState(false);
  const [state,action,pending]=useActionState(submitOfficeIntake,initial);
  function edit(key:keyof typeof fields,value:string){setFields(old=>({...old,[key]:value}));setConfirmed(false);}
  return <section id="intake" className="scroll-mt-4 rounded-2xl border border-[#69d9ef]/30 bg-[linear-gradient(140deg,#162b40,#101a29_60%,#101d2c)] p-4 md:p-6">
    <p className="text-xs tracking-[.18em] text-[#69d9ef]">EXECUTIVE REQUEST / 60 MIN</p>
    <h2 className="mt-2 text-xl font-semibold">대표 비서에게 강의 제작 지시</h2>
    <p className="mt-2 text-xs leading-5 text-[#9aaec4]">현재 지원하는 업무는 60분 강의안 제작입니다. 접수만으로 모델 실행, 비용 발생, 대표 승인 또는 외부 발송을 하지 않습니다. 초기 실전 시험에는 가상의 교육 조건만 입력하세요.</p>
    {!enabled?<p role="status" className="mt-4 rounded-lg border border-[#eac57b]/30 bg-[#17212e] p-3 text-sm text-[#eac57b]">운영 저장 기능 잠금 · 업무를 등록할 수 없습니다.</p>:<form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="requestId" value={id}/>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block text-sm">강의 주제<input className={field} name="topic" value={fields.topic} onChange={e=>edit("topic",e.target.value)} required maxLength={160} placeholder="예: 생성형 AI 프롬프트 작성"/></label>
        <label className="block text-sm">교육 대상<input className={field} name="audience" value={fields.audience} onChange={e=>edit("audience",e.target.value)} required maxLength={300} placeholder="예: AI 초보 성인"/></label>
        <label className="block text-sm">학습 수준<select className={field} name="level" value={fields.level} onChange={e=>edit("level",e.target.value)}>{levels.map(x=><option key={x}>{x}</option>)}</select></label>
        <label className="flex items-end gap-2 pb-3 text-sm"><input type="checkbox" name="exercise" value="yes" checked={exercise} onChange={e=>{setExercise(e.target.checked);setConfirmed(false)}}/> 실습 포함</label>
      </div>
      {([["objective","교육 목표",1000,true],["outcome","학습 결과물",1000,false],["topics","포함할 내용",1500,false],["notes","특별 요청",1500,false]] as const).map(([key,label,max,required])=><label key={key} className="block text-sm">{label}<textarea className={field} rows={2} name={key} value={fields[key]} onChange={e=>edit(key,e.target.value)} maxLength={max} required={required}/></label>)}
      <div className="rounded-lg border border-[#69d9ef]/20 bg-[#0b1422] p-3 text-xs leading-6 text-[#b5c8d9]">배정 경로: 3F-02 강의안 작성 → 3F-03 독립 검수 → 대표 승인 → 4F-03 PPT 생성 → 대표 디자인 승인 → 5F-03 홍보 초안 → 대표 최종 내부 승인.</div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirmed" value="yes" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> 입력 내용을 확인했습니다. 내부 업무 접수만 요청합니다.</label>
      <button disabled={pending||!confirmed} type="submit" className="rounded-lg bg-[#69d9ef] px-4 py-3 text-sm font-semibold text-[#071625] disabled:opacity-40">{pending?"접수 확인 중":"업무 접수 및 강의기획 배정"}</button>
      {state.kind!=="idle"&&<div role="alert" className="rounded-lg border border-[#eac57b]/35 p-3 text-sm text-[#eac57b]"><p>{state.kind==="invalid"?"입력과 확인 항목을 점검해 주세요.":"접수 완료 여부를 확인하지 못했습니다. 입력은 유지됩니다. 새 업무를 만들기 전에 기존 ID로 접수 상태를 확인하세요."}</p>{state.requestId&&<Link href={"/office/tasks/trial?task="+encodeURIComponent(state.requestId)} className="mt-2 inline-block text-[#69d9ef]">기존 접수 ID 확인</Link>}</div>}
    </form>}
  </section>;
}
