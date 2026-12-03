import { describe,it,expect } from "vitest";
import { projectStaffActivity,staffHandoffs,rehearsalRoute } from "./staff-activity";
import { startScene,advanceScene } from "./activity-rehearsal";
import type { BoardRow,BoardResult } from "./task-board";
const row:BoardRow={id:"00000000-0000-4000-8000-000000000001",topic:"가상 업무",status:"RECEIVED",version:1,cycle:0,attemptCount:0,workflow:"lecture_v1",drafterSlot:"3F-02",reviewerSlot:"3F-03",running:false,claimedAt:null,updatedAt:"2026-01-01T00:00:00Z"};
describe("office activity evidence",()=>{
  it("keeps unconnected roles distinct from unavailable storage",()=>{
    const p=projectStaffActivity({kind:"disabled"});
    expect(Object.keys(p)).toHaveLength(27);
    expect(p["3F-02"].kind).toBe("UNAVAILABLE");
    expect(p["4F-01"].kind).toBe("DISCONNECTED");
    expect(p["3F-02"].count).toBeNull();
  });
  it("never infers idle or work from empty and locked records",()=>{
    expect(projectStaffActivity({kind:"ready",rows:[]})["3F-02"].kind).toBe("NO_RECORD");
    const p=projectStaffActivity({kind:"ready",rows:[{...row,running:true,claimedAt:row.updatedAt}]});
    expect(p["3F-02"].kind).toBe("LOCKED");
    expect(p["3F-03"].kind).toBe("LOCKED");
    expect(p["3F-02"].detail).toContain("실제 가동 여부는 확인되지");
    expect(p["3F-01"].count).toBeNull();
  });
  it("prioritizes unresolved work over approvals",()=>{
    const board:BoardResult={kind:"ready",rows:[{...row,status:"APPROVED"},{...row,id:"2",status:"READY_FOR_APPROVAL"},{...row,id:"3",status:"FAILED"}]};
    expect(projectStaffActivity(board)["3F-03"].kind).toBe("ATTENTION");
  });
  it("never creates fabricated handoffs",()=>{
    expect(staffHandoffs("3F-02",{kind:"unavailable"})).toEqual([]);
    expect(staffHandoffs("B1-01",{kind:"ready",rows:[]})).toEqual([]);
  });
});
describe("exclusive rehearsal controller",()=>{
  it("keeps security staff in their restricted floor",()=>{
    expect(rehearsalRoute("B1-05","coffee").target).toBe("B1-휴게공간");
    expect(rehearsalRoute("B1-05","report").target).toBe("B1-01");
    expect(startScene(null,{kind:"meeting",scope:"B1"}).participants).toHaveLength(7);
    expect(startScene(null,{kind:"meeting",scope:"ALL"}).participants).toHaveLength(20);
  });
  it("serializes scene execution and returns to desk",()=>{
    const active=startScene(null,{kind:"staff",slotId:"3F-02",action:"coffee"});
    expect(active.phases.at(-1)?.location).toBe("3F-02");
    expect(()=>startScene(active,{kind:"meeting",scope:"3F"})).toThrow("OFFICE_REHEARSAL_BUSY");
    const next=advanceScene(active);
    expect(next?.phases[next.index].label).toBe("커피 휴식 시연");
    expect(advanceScene(advanceScene(next))).toBeNull();
  });
  it("rejects unknown slots",()=>{
    expect(()=>startScene(null,{kind:"staff",slotId:"unknown",action:"desk"})).toThrow();
  });
});
