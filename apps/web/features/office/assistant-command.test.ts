import { describe,it,expect,vi } from "vitest";
import { beginLocalCommand, parseBriefingCommand, type LocalRecognizer, type VoiceState } from "./assistant-command";

class FakeRecognition implements LocalRecognizer {
  static latest:FakeRecognition;
  static available=vi.fn(async (_options:{langs:string[];processLocally:true})=>"available");
  processLocally=false;
  lang="";
  continuous=true;
  interimResults=true;
  maxAlternatives=9;
  onresult:LocalRecognizer["onresult"]=null;
  onerror:LocalRecognizer["onerror"]=null;
  onend:LocalRecognizer["onend"]=null;
  start=vi.fn();
  abort=vi.fn();
  constructor(){FakeRecognition.latest=this;}
}
function callbacks(){
  const states:VoiceState[]=[];
  return {states,onState:(state:VoiceState)=>states.push(state),onTranscript:vi.fn()};
}
async function flush(){await Promise.resolve();await Promise.resolve();}
describe("executive assistant commands",()=>{
  it("routes only recognized read-only requests",()=>{
    expect(parseBriefingCommand(" 업무 현황 알려줘! ")).toBe("overview");
    expect(parseBriefingCommand("승인 대기 보여줘")).toBe("approval");
    expect(parseBriefingCommand("확인 필요한 업무 알려줘")).toBe("attention");
    expect(parseBriefingCommand("인수인계 기록 보여줘")).toBe("handoffs");
  });
  it("never interprets sensitive or ambiguous commands as actions",()=>{
    for(const cmd of ["승인해","승인 대기 보여줘 및 결제해","강의안 실행해","환불해","카카오톡 발송","비서 호출","",null,"x".repeat(161)])
      expect(parseBriefingCommand(cmd)).toBeNull();
  });
  it("requires installed on-device Korean before opening microphone",async()=>{
    FakeRecognition.available.mockResolvedValueOnce("available");
    const c=callbacks();
    const session=beginLocalCommand(FakeRecognition,c);
    await flush();
    const recognition=FakeRecognition.latest;
    expect(FakeRecognition.available).toHaveBeenLastCalledWith({langs:["ko-KR"],processLocally:true});
    expect(recognition.processLocally).toBe(true);
    expect(recognition.lang).toBe("ko-KR");
    expect(recognition.continuous).toBe(false);
    expect(recognition.start).toHaveBeenCalledTimes(1);
    expect(c.states).toEqual(["checking","listening"]);
    recognition.onresult?.({results:[{isFinal:true,0:{transcript:"승인 대기 보여줘"}}]});
    expect(recognition.abort).toHaveBeenCalledTimes(1);
    expect(c.onTranscript).toHaveBeenCalledWith("승인 대기 보여줘");
    expect(c.states.at(-1)).toBe("transcript");
    session.cancel();
    expect(recognition.abort).toHaveBeenCalledTimes(1);
  });
  it("refuses unsupported and unavailable recognition without cloud fallback",async()=>{
    const a=callbacks();
    beginLocalCommand(undefined,a);
    expect(a.states).toEqual(["unsupported"]);
    FakeRecognition.available.mockResolvedValueOnce("downloadable");
    const b=callbacks();
    beginLocalCommand(FakeRecognition,b);
    await flush();
    expect(FakeRecognition.latest.start).not.toHaveBeenCalled();
    expect(b.states).toEqual(["checking","unavailable"]);
    expect(b.onTranscript).not.toHaveBeenCalled();
  });
  it("cancels pending availability before a microphone can start",async()=>{
    let resolve!: (status:string)=>void;
    FakeRecognition.available.mockImplementationOnce(()=>new Promise<string>(r=>{resolve=r;}));
    const c=callbacks();
    const session=beginLocalCommand(FakeRecognition,c);
    session.cancel();resolve("available");await flush();
    expect(FakeRecognition.latest.start).not.toHaveBeenCalled();
    expect(c.states).toEqual(["checking","cancelled"]);
  });
  it("stops listening at the timeout and discards later results",async()=>{
    vi.useFakeTimers();
    try{
      FakeRecognition.available.mockResolvedValueOnce("available");
      const c=callbacks();
      beginLocalCommand(FakeRecognition,c,50);
      await flush();
      const r=FakeRecognition.latest;
      const late=r.onresult;
      vi.advanceTimersByTime(50);
      expect(r.abort).toHaveBeenCalledTimes(1);
      expect(c.states.at(-1)).toBe("timeout");
      late?.({results:[{isFinal:true,0:{transcript:"업무 현황"}}]});
      expect(c.onTranscript).not.toHaveBeenCalled();
    }finally{vi.useRealTimers();}
  });
});
