"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { makeBriefing, type BriefingMode } from "./briefing";
import { COMMAND_EXAMPLES, parseBriefingCommand, beginLocalCommand, type LocalRecognizerConstructor, type VoiceState } from "./assistant-command";
import type { BoardResult } from "./task-board";
import type { HandoffResult } from "./handoffs";
const voiceLabels:Record<VoiceState,string>={
  checking:"기기 내 한국어 인식 가능 여부 확인 중",
  listening:"듣는 중 · 최대 12초",transcript:"음성을 문자로 변환했습니다. 내용 확인 후 실행하세요.",
  unsupported:"기기 내 음성 인식 미지원 · 문자 명령을 사용하세요.",
  unavailable:"한국어 로컬 음성 인식이 준비되지 않았습니다. 문자 명령을 사용하세요.",
  error:"음성 인식을 완료하지 못했습니다. 권한 또는 기기 설정을 확인하세요.",
  ended:"듣기가 종료되었습니다.",cancelled:"마이크 듣기를 중지했습니다.",timeout:"듣기 시간이 종료되었습니다."
};
const options:readonly {id:BriefingMode;label:string}[]=[
  {id:"overview",label:"업무 브리핑"},{id:"approval",label:"승인 대기"},{id:"attention",label:"확인 필요"},{id:"handoffs",label:"인수인계 기록"}
];
export function ExecutiveBriefing({board,handoffs}:{board:BoardResult;handoffs:HandoffResult}){
  const [mode,setMode]=useState<BriefingMode>("overview");
  const [open,setOpen]=useState(false);
  const [command,setCommand]=useState("");
  const [commandStatus,setCommandStatus]=useState("");
  const [captureState,setCaptureState]=useState<VoiceState|null>(null);
  const capture=useRef<{cancel:()=>void}|null>(null);
  const mounted=useRef(false);
  const [voiceStatus,setVoiceStatus]=useState("");
  const speech=useRef<SpeechSynthesisUtterance|null>(null);
  const briefing=makeBriefing(mode,board,handoffs);
  useEffect(()=>()=>{if(speech.current&&"speechSynthesis" in window){speech.current.onend=null;speech.current.onerror=null;window.speechSynthesis.cancel();speech.current=null;}},[]);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;capture.current?.cancel();capture.current=null;};
  },[]);
  function cancelCapture(){capture.current?.cancel();capture.current=null;}
  function submitCommand(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    cancelCapture();stop();
    const next=parseBriefingCommand(command);
    if(!next){setCommandStatus("대표님, 아직 지원하지 않는 명령입니다. 현재 비서는 업무 조회만 할 수 있습니다.");return;}
    setMode(next);
    setCommandStatus("조회 명령을 선택했습니다. 아래에 현재 저장된 브리핑을 표시합니다.");
  }
  function startCapture(){
    cancelCapture();stop();setCommandStatus("");
    const browser=window as unknown as {SpeechRecognition?:LocalRecognizerConstructor;webkitSpeechRecognition?:LocalRecognizerConstructor};
    capture.current=beginLocalCommand(browser.SpeechRecognition??browser.webkitSpeechRecognition,{
      onState(state){if(mounted.current)setCaptureState(state);},
      onTranscript(text){if(mounted.current){setCommand(text);setCommandStatus("인식된 문장을 확인한 후 명령 실행을 누르세요.");}}
    });
  }
  function toggle(){
    if(open){cancelCapture();stop();setCaptureState(null);}
    setOpen(!open);
  }
  function stop(){
    if(speech.current&&"speechSynthesis" in window){speech.current.onend=null;speech.current.onerror=null;window.speechSynthesis.cancel();speech.current=null;}
    setVoiceStatus("");
  }
  function speak(){
    cancelCapture();stop();
    if(!("speechSynthesis" in window)||!("SpeechSynthesisUtterance" in window)){setVoiceStatus("이 브라우저는 음성 읽기를 지원하지 않습니다.");return;}
    const engine=window.speechSynthesis;
    const voice=engine.getVoices().find(v=>v.localService&&/^ko([-_]|$)/i.test(v.lang));
    if(!voice){setVoiceStatus("기기에 한국어 로컬 음성이 준비되지 않았습니다. 외부 음성 서비스를 호출하지 않습니다.");return;}
    const utterance=new SpeechSynthesisUtterance(briefing.text);
    utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=0.95;
    utterance.onend=()=>{if(speech.current===utterance){speech.current=null;setVoiceStatus("읽기 완료");}};
    utterance.onerror=()=>{if(speech.current===utterance){speech.current=null;setVoiceStatus("음성 재생을 완료하지 못했습니다.");}};
    speech.current=utterance;
    try{engine.speak(utterance);setVoiceStatus("브리핑 음성 재생 중");}catch{speech.current=null;setVoiceStatus("음성 재생을 시작하지 못했습니다.");}
  }
  return <section className="rounded-2xl border border-[#69d9ef]/30 bg-[#111a29] p-4 md:p-6">
    <div className="flex flex-wrap items-center gap-4">
      <div className={"relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#69d9ef]/40 bg-[#142c40] "+(open?"office-hologram-present":"opacity-60")} aria-hidden="true">
        <svg viewBox="0 0 80 80" className="h-full w-full [shape-rendering:crispEdges]">
          <ellipse cx="40" cy="67" rx="27" ry="6" fill="#69d9ef" opacity=".16"/><path d="M12 68H68M20 73H60" stroke="#69d9ef" strokeWidth="2"/>
          <path d="M24 22H29V16H51V22H56V45H50V51H30V45H24Z" fill="#69d9ef" opacity=".18"/>
          <path d="M26 20H54V26H58V43H51V50H29V43H22V26H26Z" stroke="#69d9ef" fill="none" strokeWidth="2"/>
          <rect x="31" y="30" width="6" height="4" fill="#b2f4ff"/><rect x="43" y="30" width="6" height="4" fill="#b2f4ff"/><path d="M34 41H46" stroke="#b2f4ff" strokeWidth="2"/>
          <path d="M31 53H49L59 64H21Z" fill="#69d9ef" opacity=".25"/><path d="M6 13H74M6 8H19M61 8H74" stroke="#457487" strokeWidth="1"/>
        </svg>
      </div>
      <div className="min-w-0 flex-1"><p className="text-xs font-semibold tracking-widest text-[#69d9ef]">EXECUTIVE ASSISTANT / READ ONLY</p><h2 className="mt-2 text-xl font-semibold">대표 보조 AI · 브리핑</h2><p className="mt-2 text-xs leading-5 text-[#9aaec4]">업무 조회 전용 비서입니다. 모델 기반 자유 대화와 실제 업무 실행 권한은 연결 전입니다.</p></div>
      <button type="button" aria-expanded={open} aria-controls="office-assistant-controls" onClick={toggle} className="rounded-lg border border-[#69d9ef]/40 px-4 py-2 text-sm font-semibold text-[#69d9ef]">{open?"비서 닫기":"비서 호출"}</button>
    </div>
    <style>{`@keyframes officeHologramAppear{0%{opacity:0;transform:scaleY(.15);filter:brightness(2)} 100%{opacity:1;transform:scaleY(1);filter:brightness(1)}} @media(prefers-reduced-motion:no-preference){.office-hologram-present{animation:officeHologramAppear .65s ease-out both}}`}</style>
    {open&&<div id="office-assistant-controls" className="mt-4">
    <form onSubmit={submitCommand} className="space-y-2 rounded-xl border border-white/10 bg-[#0b1422] p-3">
      <label className="block text-xs font-medium text-[#a3b6c9]">대표 명령 입력
        <input value={command} onChange={e=>setCommand(e.target.value)} maxLength={160} placeholder="예: 승인 대기 보여줘" className="mt-2 w-full rounded-lg border border-white/15 bg-[#111a29] px-3 py-3 text-sm text-white"/>
      </label>
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={!command.trim()} className="rounded-lg bg-[#69d9ef] px-3 py-2 text-xs font-semibold text-[#071625] disabled:opacity-40">명령 실행</button><button type="button" onClick={startCapture} disabled={captureState==="checking"||captureState==="listening"} className="rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-40">마이크 듣기</button><button type="button" onClick={cancelCapture} disabled={captureState!=="checking"&&captureState!=="listening"} className="rounded-lg border border-white/15 px-3 py-2 text-xs disabled:opacity-40">듣기 중지</button></div>
      <p className="text-xs leading-5 text-[#9aaec4]" role="status">{captureState?voiceLabels[captureState]:"마이크는 버튼을 누를 때만 켜지고, 로컬 한국어 음성 인식이 가능한 경우에만 동작합니다."}</p>
      <p className="text-xs leading-5 text-[#9aaec4]">지원 명령: {COMMAND_EXAMPLES.join(" / ")}. 승인·결제·외부 발송·업무 실행은 비서 명령으로 처리하지 않습니다.</p>
      {commandStatus&&<p role="status" className="text-xs text-[#69d9ef]">{commandStatus}</p>}
    </form>
    <div className="mt-4 flex flex-wrap gap-2">{options.map(o=><button key={o.id} type="button" aria-pressed={mode===o.id} onClick={()=>{cancelCapture();stop();setMode(o.id)}} className={"rounded-lg border px-3 py-2 text-xs font-semibold "+(mode===o.id?"border-[#69d9ef] bg-[#203c50] text-[#b2f4ff]":"border-white/15 hover:bg-white/5")}>{o.label}</button>)}</div>
    <p className="mt-4 rounded-xl border border-white/10 bg-[#0b1422] p-4 text-sm leading-7" aria-live="polite">{briefing.text}</p>
    {briefing.items.length>0&&<div className="mt-3 space-y-2"><p className="text-xs text-[#9aaec4]">확인할 기록 · 최대 8건</p>{briefing.items.map((item,i)=><Link key={item.id+"-"+i} href={"/office/tasks/trial?task="+encodeURIComponent(item.id)} className="block rounded-lg border border-white/10 px-3 py-2 text-sm hover:border-[#69d9ef]/40"><span className="break-words font-medium text-[#69d9ef]">{item.topic||"제목 없음"}</span><span className="mt-1 block text-xs text-[#9aaec4]">{item.detail}</span></Link>)}</div>}
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={speak} className="rounded-lg border border-[#69d9ef]/40 px-3 py-2 text-xs text-[#69d9ef]">기기 음성으로 읽기</button><button type="button" onClick={stop} className="rounded-lg border border-white/15 px-3 py-2 text-xs">음성 중지</button><Link href="/office" className="rounded-lg border border-white/15 px-3 py-2 text-xs">브리핑 새로고침</Link></div>
    <p className="mt-2 text-xs text-[#9aaec4]" role="status">{voiceStatus||"읽기 버튼을 누를 때만 기기 내 한국어 음성으로 요약을 읽습니다."}</p>
    </div>}
  </section>;
}
