import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest,NextResponse } from "next/server";
import { z } from "zod";
import { getGuestSessionIdentity,guestAuthorizationError } from "@/lib/guest-auth";
import { uploadProfilePhoto,deleteProfilePhoto } from "@/lib/profile-photo";
import GuestAccountDB from "@/models/GuestAccountDB";
const Photo=z.object({photo:z.string().max(900000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)}).strict();
async function handlePATCH(request:NextRequest){
 const identity=await getGuestSessionIdentity(request);
 if(!identity)return guestAuthorizationError();
 const data=Photo.safeParse(await request.json().catch(()=>null));
 if(!data.success)return NextResponse.json({message:"Foto inválida."},{status:400});
 try{
  const uploaded=await uploadProfilePhoto(identity.accountId,data.data.photo);
  const previous=await GuestAccountDB.findOneAndUpdate({_id:identity.accountId,active:{$ne:false}},{$set:{profilePicture:uploaded,profilePictureUpdatedAt:new Date()}},{new:false,runValidators:true}).select("profilePicture").lean();
  if(!previous){await deleteProfilePhoto(identity.accountId,uploaded).catch(()=>{});return guestAuthorizationError();}
  if(previous.profilePicture&&previous.profilePicture!==uploaded)await deleteProfilePhoto(identity.accountId,previous.profilePicture).catch(()=>console.warn("Previous guest photo cleanup failed"));
  return NextResponse.json({picture:uploaded},{headers:{"Cache-Control":"private, no-store"}});
 }catch {logApiError("/api/guest/account/photo");return NextResponse.json({message:"Não foi possível salvar a foto."},{status:500});}
}

export const PATCH = withApiContract({
  method: "PATCH",
  route: "/api/guest/account/photo",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "json", maxBytes: 900128 },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePATCH);
