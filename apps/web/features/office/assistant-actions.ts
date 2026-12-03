"use server";
import { redirect } from "next/navigation";
import { createOfficeTrial } from "./trial-service";
export type IntakeState={kind:"idle"}|{kind:"invalid"|"uncertain";requestId:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function submitOfficeIntake(_state:IntakeState,data:FormData):Promise<IntakeState>{
  const raw=data.get("requestId");
  const id=typeof raw==="string"&&uuid.test(raw)?raw.toLowerCase():"";
  if(!id||data.get("confirmed")!=="yes")return {kind:"invalid",requestId:id};
  // Only create an internal task. Never run the AI, approve, send or publish.
  try{
    await createOfficeTrial(id,{topic:data.get("topic"),audience:data.get("audience"),level:data.get("level"),objective:data.get("objective"),outcome:data.get("outcome"),topics:data.get("topics"),exercise:data.get("exercise")==="yes",notes:data.get("notes")});
  }catch{return {kind:"uncertain",requestId:id};}
  redirect("/office/assistant?task="+encodeURIComponent(id)+"#projects");
}
