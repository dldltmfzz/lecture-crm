import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/profile";
import { isRepresentative } from "@/features/office/workflow";
import { OfficeCommandCenter } from "@/features/office/office-command-center";
import { OfficeWorkBoard } from "@/features/office/office-work-board";
import { readOfficeBoard, readOfficeHandoffs, readOfficeExecutions } from "@/features/office/trial-service";
import { OfficeHandoffPanel } from "@/features/office/office-handoff-panel";
import { ExecutiveBriefing } from "@/features/office/executive-briefing";
import { OfficeMeetingPlanner } from "@/features/office/office-meeting-planner";
import { OfficeStaffActivity } from "@/features/office/office-staff-activity";
import { OfficeExecutionMonitor } from "@/features/office/office-execution-monitor";
export const dynamic = "force-dynamic";
export default async function OfficePage() {
  const profile = await requireActiveProfile();
  if (!isRepresentative(profile)) redirect("/home");
  const [board,handoffs,executions] = await Promise.all([readOfficeBoard(),readOfficeHandoffs(),readOfficeExecutions()]);
  return <div className="space-y-5"><ExecutiveBriefing board={board} handoffs={handoffs}/><OfficeCommandCenter executions={executions}/><OfficeExecutionMonitor result={executions}/><OfficeStaffActivity board={board} handoffs={handoffs}/><OfficeMeetingPlanner/><OfficeWorkBoard result={board}/><OfficeHandoffPanel result={handoffs}/></div>;
}
