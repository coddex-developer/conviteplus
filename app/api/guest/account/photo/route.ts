import { NextRequest,NextResponse } from "next/server";
import { z } from "zod";
import { getGuestSessionIdentity,guestAuthorizationError } from "@/lib/guest-auth";
import { uploadProfilePhoto,deleteProfilePhoto } from "@/lib/profile-photo";
import GuestAccountDB from "@/models/GuestAccountDB";
const Photo=z.object({photo:z.string().max(900000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)}).strict();
export async function PATCH(request:NextRequest){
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
 }catch(error){console.error("Guest photo update failed",error);return NextResponse.json({message:"Não foi possível salvar a foto."},{status:500});}
}
