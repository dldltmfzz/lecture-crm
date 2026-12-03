import { describe,it,expect } from "vitest";
import { buildDesignArtifact,assertDesignArtifact,marketingFacts,marketingText,parseCollaboration,nextCollaborationOperation } from "./collaboration";
import { createTask,runLectureWorkflow,demoPorts,decideTask } from "./workflow";
const actor={job_role:"CEO",permission_level:"SUPER_ADMIN",account_status:"ACTIVE"};
const id="00000000-0000-4000-8000-000000000201";
const input={topic:"프롬프트 실무",audience:"초보 학습자",level:"완전 초보",objective:"명확한 업무 지시",outcome:"업무 지시서",topics:"조건과 출력",exercise:true,notes:""};
async function fixture(){
  const task=await runLectureWorkflow(createTask(input,id),demoPorts);
  return {task:decideTask(task,"APPROVE",actor),version:3,running:false};
}
describe("cross-department collaboration",()=>{
  it("generates repeatable actual PowerPoint bytes for the approved source",async()=>{
    const s=await fixture(),a=await buildDesignArtifact(s,3),b=await buildDesignArtifact(s,3);
    expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(a.sha256).toBe(b.sha256);
    expect(a.bytes).toEqual(b.bytes);
    expect(a.bytes.slice(0,4)).toEqual(new Uint8Array([80,75,3,4]));
    expect(a.slideCount).toBeGreaterThanOrEqual(9);
    await expect(buildDesignArtifact(s,2)).rejects.toThrow("NOT_APPROVED");
  });
  it("keeps promotional facts tied to the approved lecture without invented prices",async()=>{
    const s=await fixture(),a=await buildDesignArtifact(s,3);
    const m=marketingFacts(s,3,a.sha256);
    expect(m.title).toBe(input.topic);
    expect(m.durationMinutes).toBe(60);
    expect(m.designSha256).toBe(a.sha256);
    expect(marketingText(m)).toContain("일정·장소·수강료: 별도 확인");
    expect(Object.keys(m)).toHaveLength(6);
  });
  it("checks manifest stage and file identity and strips unrelated owner metadata",async()=>{
    const s=await fixture(),a=await buildDesignArtifact(s,3);
    const row={task_id:id,lecture_version:3,version:1,stage:"DESIGN_READY",design_sha256:a.sha256,design_bytes:a.size,slide_count:a.slideCount,created_at:"2026-01-01T00:00:00Z",design_approved_at:null,marketing_prepared_at:null,marketing_approved_at:null,marketing:null};
    const record=parseCollaboration({...row,owner_auth_user_id:"ignored"},id,3)!;
    expect(record).toEqual(row);
    expect(nextCollaborationOperation(record)).toBe("APPROVE_DESIGN");
    expect(()=>assertDesignArtifact(record,a)).not.toThrow();
    expect(()=>assertDesignArtifact(record,{...a,sha256:"b".repeat(64)})).toThrow("OFFICE_ARTIFACT_CHANGED");
    expect(()=>parseCollaboration({...row,stage:"MARKETING_APPROVED"},id,3)).toThrow("OFFICE_COLLAB_RESPONSE");
    expect(()=>parseCollaboration(row,id,2)).toThrow("OFFICE_COLLAB_RESPONSE");
  });
});
