import { describe, it, expect } from "vitest";
import { makeBriefing } from "./briefing";
import type { BoardResult, BoardRow } from "./task-board";
import type { HandoffResult } from "./handoffs";

const base:BoardRow={id:"00000000-0000-4000-8000-000000000001",topic:"테스트 강의",status:"RECEIVED",version:1,cycle:0,attemptCount:0,workflow:"lecture_v1",drafterSlot:"3F-02",reviewerSlot:"3F-03",running:false,claimedAt:null,updatedAt:"2026-01-01T00:00:00Z"};
const none:HandoffResult={kind:"disabled"};
const board:BoardResult={kind:"ready",rows:[base,{...base,id:"2",status:"READY_FOR_APPROVAL"},{...base,id:"3",status:"NEEDS_REPRESENTATIVE_REVIEW"},{...base,id:"4",status:"RECEIVED",running:true,claimedAt:base.updatedAt},{...base,id:"5",status:"FAILED"},{...base,id:"6",status:"APPROVED"}]};
describe("representative briefing",()=>{
  it("does not turn missing data into zero",()=>{
    const unavailable=makeBriefing("overview",{kind:"unavailable"},none);
    expect(unavailable.text).toContain("조회에 실패");
    expect(unavailable.items).toHaveLength(0);
    expect(makeBriefing("approval",{kind:"disabled"},none).text).toContain("비활성화");
  });
  it("separates ready for approval from manual review and locks",()=>{
    const result=makeBriefing("approval",board,none);
    expect(result.text).toContain("최종 승인 대기는 1건");
    expect(result.items.map(i=>i.id)).toEqual(["2"]);
  });
  it("counts locks as uncertain rather than live",()=>{
    const result=makeBriefing("attention",board,none);
    expect(result.text).toContain("확인이 필요한 업무는 3건");
    expect(result.text).toContain("실제 가동 중이라는 뜻은 아닙니다");
    expect(result.items.map(i=>i.id)).toEqual(["3","4","5"]);
  });
  it("reports only bounded snapshot counts",()=>{
    const result=makeBriefing("overview",board,none);
    expect(result.text).toContain("6건");
    expect(result.text).toContain("승인 완료 1건");
    expect(result.text).toContain("최대 50건");
  });
  it("distinguishes a genuinely empty list from unavailable",()=>{
    expect(makeBriefing("overview",{kind:"ready",rows:[]},none).text).toContain("조회된 업무는 0건");
    expect(makeBriefing("handoffs",board,{kind:"unavailable"}).text).toContain("기록이 없다고 판단할 수 없습니다");
  });
  it("labels handoffs as confirmed response order, not approved output",()=>{
    const h:HandoffResult={kind:"ready",rows:[{id:"a".repeat(32),taskId:base.id,topic:base.topic,fromSlot:"3F-02",toSlot:"3F-03",sequence:2,at:base.updatedAt,confirmedAt:base.updatedAt}]};
    expect(makeBriefing("handoffs",board,h).text).toContain("품질 통과 또는 대표 승인을 뜻하지 않습니다");
    expect(makeBriefing("handoffs",board,h).items[0].detail).toContain("3F-02 → 3F-03");
  });
  it("bounds detailed items",()=>{
    const many:BoardResult={kind:"ready",rows:Array.from({length:20},(_,i)=>({...base,id:String(i),status:"FAILED"}))};
    expect(makeBriefing("attention",many,none).items).toHaveLength(8);
  });
});
