import { resolveProfilePictures } from "@/lib/shared-profile-picture";
import GuestAccountDB from "@/models/GuestAccountDB";
import type { Types } from "mongoose";
import { googleProfileName } from "@/lib/google-profile";
import UserDB from "@/models/UserDB";

type Profile = { name: string; picture: string | null };

export async function getSupportOrganizerProfiles(requesterIds: Array<string | Types.ObjectId>) {
  const ids = [...new Set(requesterIds.map(String))];
  if (!ids.length) return new Map<string, Profile>();

  const users = await UserDB.find({ _id: { $in: ids }, role: "organizer" })
    .select("name googleName googlePicture login emailVerifiedAt profilePicture profilePictureUpdatedAt")
    .lean<Array<{ _id: Types.ObjectId; name: string; googleName?: string; googlePicture?: string; login?: string; emailVerifiedAt?: Date; profilePicture?: string; profilePictureUpdatedAt?: Date }>>();
  const pictures = await resolveProfilePictures("organizer",users);
  return new Map(users.map((user) => [String(user._id), {
    name: googleProfileName(user.googleName) || user.name?.trim() || "Organizador",
    picture: pictures.get(String(user._id)) ?? null,
  }]));
}

export async function getSupportGuestProfiles(requesterIds:Array<string|Types.ObjectId>){
 const ids=[...new Set(requesterIds.map(String))];
 if(!ids.length)return new Map<string,Profile>();
 const users=await GuestAccountDB.find({_id:{$in:ids}}).select("name email emailVerified googlePicture profilePicture profilePictureUpdatedAt").lean();
 const pictures=await resolveProfilePictures("guest",users);
 return new Map(users.map(user=>[String(user._id),{name:user.name?.trim()||"Convidado",picture:pictures.get(String(user._id))??null}]));
}
