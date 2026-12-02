import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/profile";
import { isRepresentative } from "@/features/office/workflow";
import { OfficeCommandCenter } from "@/features/office/office-command-center";
export const dynamic = "force-dynamic";
export default async function OfficePage() {
  const profile = await requireActiveProfile();
  if (!isRepresentative(profile)) redirect("/home");
  return <OfficeCommandCenter/>;
}
