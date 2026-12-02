import { describe,it,expect } from "vitest";
import { meetingParticipants,meetingRoom,meetingRoutes,REHEARSAL_SCHEDULE,validateMeetingSchedule,summarizeRehearsalVotes } from "./meeting-planner";

describe("office meeting rehearsal",()=>{
  it("keeps all 20 business roles separate from the seven security roles",()=>{
    expect(meetingParticipants("ALL")).toHaveLength(20);
    expect(meetingParticipants("B1")).toHaveLength(7);
    expect(meetingParticipants("3F")).toHaveLength(4);
    expect(meetingParticipants("ALL").some(s=>s.floor==="B1")).toBe(false);
    expect(meetingRoom("ALL")).toBe("1F");
    expect(meetingRoom("B1")).toBe("B1");
  });
  it("plans actual floor routes without inventing additional participants",()=>{
    const routes=meetingRoutes("ALL");
    expect(routes).toHaveLength(5);
    expect(routes.flatMap(r=>r.participants)).toHaveLength(20);
    expect(routes.filter(r=>r.elevator)).toHaveLength(4);
    expect(meetingRoutes("B1")[0].elevator).toBe(false);
  });
  it("validates defaults and rejects overlapping shared-room bookings",()=>{
    expect(validateMeetingSchedule(REHEARSAL_SCHEDULE)).toHaveLength(7);
    const [all,marketing]=REHEARSAL_SCHEDULE;
    expect(()=>validateMeetingSchedule([all,{...marketing,time:all.time}])).toThrow("OFFICE_MEETING_ROOM_CONFLICT");
    const security=REHEARSAL_SCHEDULE.at(-1)!;
    expect(validateMeetingSchedule([all,{...security,time:all.time}])).toHaveLength(2);
  });
  it("rejects invalid times, durations, duplicates, and empty topics",()=>{
    const p=REHEARSAL_SCHEDULE[0];
    for(const plans of [[{...p,time:"25:00"}],[{...p,time:"23:55",minutes:20}],[{...p,minutes:0}],[p,p],[{...p,topic:" "}]]){
      expect(()=>validateMeetingSchedule(plans)).toThrow();
    }
  });
  it("requires eleven affirmative votes for the complete twenty-role rehearsal",()=>{
    const people=meetingParticipants("ALL");
    const votes=Object.fromEntries(people.map((s,i)=>[s.id,i<11?"yes" as const:"no" as const]));
    const result=summarizeRehearsalVotes("ALL",votes);
    expect(result.threshold).toBe(11);
    expect(result.proposalReady).toBe(true);
    expect(result.requiresRepresentativeApproval).toBe(true);
    expect(summarizeRehearsalVotes("ALL",{[people[0].id]:"yes"}).proposalReady).toBe(false);
    expect(()=>summarizeRehearsalVotes("ALL",{"B1-01":"yes"})).toThrow("OFFICE_MEETING_VOTE");
  });
});
