import { redirect } from "next/navigation";
import { requireActiveProfile } from "@/lib/auth/profile";
import { isRepresentative } from "@/features/office/workflow";

export default async function OfficeLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireActiveProfile();
  if (!isRepresentative(profile)) redirect("/home");
  return children;
}
