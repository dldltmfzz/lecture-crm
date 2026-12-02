import { readOfficeTrial } from "@/features/office/trial-service";
import { approvedLectureDraft, buildLecturePptx } from "@/features/office/lecture-pptx";

export const dynamic="force-dynamic";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(request:Request){
  const params=new URL(request.url).searchParams;
  const id=params.get("task")??"";
  const versionText=params.get("version")??"";
  const version=Number(versionText);
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  if(!uuid.test(id)||!/^\d{1,16}$/.test(versionText)||!Number.isSafeInteger(version)||version<1)return new Response("Invalid request",{status:400,headers});
  try{
    // Route handlers do not inherit page/layout authorization. Re-read the task
    // through the authenticated server service and validate the exact version.
    const snapshot=await readOfficeTrial(id.toLowerCase());
    const draft=approvedLectureDraft(snapshot,version);
    const pptx=buildLecturePptx(draft);
    return new Response(Uint8Array.from(pptx).buffer,{headers:{...headers,"Content-Type":"application/vnd.openxmlformats-officedocument.presentationml.presentation","Content-Disposition":'attachment; filename="lecture-'+id.toLowerCase()+'-v'+version+'.pptx"'}});
  }catch{
    return new Response("Export unavailable",{status:403,headers});
  }
}
