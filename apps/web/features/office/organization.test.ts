import { describe, expect, it } from "vitest";
import { OFFICE_FLOORS, OFFICE_STAFF, EXECUTIVE_ASSISTANT, findStaff, filterStaff, summarizeOrganization, LECTURE_ASSIGNMENT, canRouteLectureFrom, assertLectureRoute } from "./organization";

describe("office organization", () => {
  it("has 27 positions across six floors", () => {
    expect(OFFICE_FLOORS.map(f => f.id)).toEqual(["5F","4F","3F","2F","1F","B1"]);
    expect(OFFICE_FLOORS.map(f => f.staff.length)).toEqual([4,4,4,4,4,7]);
    expect(summarizeOrganization()).toEqual({total:27,business:20,security:7,engineTested:2});
  });
  it("has unique slot IDs and one team lead per floor", () => {
    expect(new Set(OFFICE_STAFF.map(s=>s.id)).size).toBe(27);
    for(const f of OFFICE_FLOORS) {
      expect(f.staff.filter(s=>s.lead)).toHaveLength(1);
      expect(f.staff.every(s=>s.floor===f.id)).toBe(true);
    }
  });
  it("keeps executive assistant separate", () => {
    expect(OFFICE_STAFF.some(s=>s.role===EXECUTIVE_ASSISTANT.role)).toBe(false);
  });
  it("filters teams and searches actual roles", () => {
    expect(filterStaff("B1","")).toHaveLength(7);
    expect(filterStaff("ALL","   ")).toHaveLength(27);
    expect(filterStaff("3F","강의안 작성").map(s=>s.id)).toEqual(["3F-02"]);
    expect(filterStaff("ALL","3f-03").map(s=>s.id)).toEqual(["3F-03"]);
    expect(filterStaff("5F","강의안 작성")).toHaveLength(0);
    expect(findStaff("missing")).toBeUndefined();
  });
  it("permits only the tested lecture pair", () => {
    expect(OFFICE_STAFF.filter(s=>canRouteLectureFrom(s.id)).map(s=>s.id)).toEqual(["3F-02","3F-03"]);
    expect(canRouteLectureFrom("missing")).toBe(false);
    expect(LECTURE_ASSIGNMENT.drafterSlot).not.toBe(LECTURE_ASSIGNMENT.reviewerSlot);
  });
  it("accepts the distinct server ports", () => {
    expect(()=>assertLectureRoute({drafterId:"OFFICE_LECTURE_DRAFTER",reviewerId:"OFFICE_INDEPENDENT_REVIEWER"})).not.toThrow();
  });
  it("denies swapped, identical or unregistered ports", () => {
    for(const ports of [
      {drafterId:"OFFICE_INDEPENDENT_REVIEWER",reviewerId:"OFFICE_LECTURE_DRAFTER"},
      {drafterId:"OFFICE_LECTURE_DRAFTER",reviewerId:"OFFICE_LECTURE_DRAFTER"},
      {drafterId:"external",reviewerId:"OFFICE_INDEPENDENT_REVIEWER"},
    ]) expect(()=>assertLectureRoute(ports)).toThrow("OFFICE_ASSIGNMENT_NOT_ALLOWED");
  });
});
