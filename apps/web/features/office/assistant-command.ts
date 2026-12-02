import type { BriefingMode } from "./briefing";

export const COMMAND_EXAMPLES = ["업무 현황 알려줘","승인 대기 보여줘","확인 필요한 업무 알려줘","인수인계 기록 보여줘"] as const;

// Explicit allowlist only. No fuzzy routing to payment, approval, or execution.
const commands: Record<BriefingMode,readonly string[]> = {
  overview:["업무 브리핑","업무 현황","업무 현황 알려줘","업무 현황 보여줘","전체 업무 브리핑","업무 브리핑 해줘"],
  approval:["승인 대기","승인 대기 보여줘","승인 대기 알려줘","승인 대기 업무","승인할 업무 보여줘"],
  attention:["확인 필요","확인 필요한 업무","확인 필요한 업무 알려줘","실패 업무 보여줘","보류 업무 보여줘"],
  handoffs:["인수인계","인수인계 기록","인수인계 기록 보여줘","인수인계 기록 알려줘"]
};
function normalize(text:string){return text.normalize("NFKC").trim().replace(/[.!?。！？]+$/u,"").replace(/\s+/gu,"").toLocaleLowerCase("ko-KR");}
export function parseBriefingCommand(text:unknown):BriefingMode|null{
  if(typeof text!=="string"||text.length>160)return null;
  const normalized=normalize(text);
  for(const mode of Object.keys(commands) as BriefingMode[]){
    if(commands[mode].some(x=>normalize(x)===normalized))return mode;
  }
  return null;
}

type RecognitionResultEvent={results:ArrayLike<{isFinal:boolean;0?:{transcript:string}}>};
export interface LocalRecognizer {
  processLocally:boolean;
  lang:string;
  continuous:boolean;
  interimResults:boolean;
  maxAlternatives:number;
  onresult:((event:RecognitionResultEvent)=>void)|null;
  onerror:((event:{error?:string})=>void)|null;
  onend:(()=>void)|null;
  start():void;
  abort():void;
}
export interface LocalRecognizerConstructor {
  new():LocalRecognizer;
  available?:(options:{langs:string[];processLocally:true})=>Promise<string>;
}
export type VoiceState="checking"|"listening"|"transcript"|"unsupported"|"unavailable"|"error"|"ended"|"cancelled"|"timeout";
export function beginLocalCommand(
  ctor:LocalRecognizerConstructor|undefined,
  callbacks:{onState:(state:VoiceState)=>void;onTranscript:(text:string)=>void},
  timeoutMs=12000
):{cancel:()=>void}{
  let active=true;
  let recognition:LocalRecognizer|undefined;
  let started=false;
  let timer:ReturnType<typeof setTimeout>|undefined;
  function finish(state:VoiceState,abort=true){
    if(!active)return;
    active=false;
    if(timer!==undefined)clearTimeout(timer);
    if(recognition){
      recognition.onresult=null;recognition.onerror=null;recognition.onend=null;
      if(started&&abort){try{recognition.abort();}catch{/* already ended */}}
    }
    callbacks.onState(state);
  }
  const cancel=()=>finish("cancelled");
  if(!ctor||typeof ctor.available!=="function"){finish("unsupported");return {cancel};}
  try{
    recognition=new ctor();
    // Do not set an expando on an older remote-only implementation.
    if(!("processLocally" in recognition)){finish("unsupported");return {cancel};}
    recognition.processLocally=true;
    if(recognition.processLocally!==true){finish("unsupported");return {cancel};}
    recognition.lang="ko-KR";
    recognition.continuous=false;recognition.interimResults=false;recognition.maxAlternatives=1;
    recognition.onresult=(event)=>{
      if(!active)return;
      const result=Array.from(event.results).find(r=>r.isFinal);
      if(!result)return;
      const text=result[0]?.transcript?.trim();
      if(!text||text.length>160){finish("error");return;}
      // Stop recording before handing the text to the user. Never execute it automatically.
      finish("transcript");
      callbacks.onTranscript(text);
    };
    recognition.onerror=()=>finish("error");
    recognition.onend=()=>finish("ended",false);
    callbacks.onState("checking");
    timer=setTimeout(()=>finish("timeout"),timeoutMs);
    void ctor.available({langs:["ko-KR"],processLocally:true}).then(status=>{
      if(!active||!recognition)return;
      if(status!=="available"){finish("unavailable");return;}
      try{
        if(recognition.processLocally!==true){finish("unsupported");return;}
        started=true;
        recognition.start();
        if(active)callbacks.onState("listening");
      }catch{finish("error");}
    },()=>finish("error"));
  }catch{finish("error");}
  return {cancel};
}
