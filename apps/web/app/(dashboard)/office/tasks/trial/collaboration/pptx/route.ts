import { downloadOfficeCollaboration } from "@/features/office/trial-service";
export const dynamic="force-dynamic";
export async function GET(request:Request){
  const params=new URL(request.url).searchParams,id=params.get("task")??"",v=params.get("version")??"";
  const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||!/^\d{1,16}$/.test(v)||!Number.isSafeInteger(Number(v))||Number(v)<1)return new Response("Invalid request",{status:400,headers});
  try{
    const artifact=await downloadOfficeCollaboration(id,Number(v));
    return new Response(Uint8Array.from(artifact.bytes).buffer,{headers:{...headers,"Content-Type":"application/vnd.openxmlformats-officedocument.presentationml.presentation","Content-Disposition":'attachment; filename="lecture-'+id.toLowerCase()+'-v'+Number(v)+'-verified.pptx"'}});
  }catch{return new Response("Export unavailable",{status:403,headers});}
}
