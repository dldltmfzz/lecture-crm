import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/profile";
import { isRepresentative } from "@/features/office/workflow";
import { OfficeCommandCenter } from "@/features/office/office-command-center";
import { OfficeWorkBoard } from "@/features/office/office-work-board";
import { readOfficeBoard } from "@/features/office/trial-service";
export const dynamic = "force-dynamic";
export default async function OfficePage() {
  const profile = await requireActiveProfile();
  if (!isRepresentative(profile)) redirect("/home");
  const board = await readOfficeBoard();
  return <div className="space-y-5"><OfficeCommandCenter/><OfficeWorkBoard result={board}/></div>;
}
