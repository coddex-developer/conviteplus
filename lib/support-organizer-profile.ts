import type { Types } from "mongoose";
import { googleProfileName, googleProfilePicture } from "@/lib/google-profile";
import UserDB from "@/models/UserDB";

type Profile = { name: string; picture: string | null };

export async function getSupportOrganizerProfiles(requesterIds: Array<string | Types.ObjectId>) {
  const ids = [...new Set(requesterIds.map(String))];
  if (!ids.length) return new Map<string, Profile>();

  const users = await UserDB.find({ _id: { $in: ids }, role: "organizer" })
    .select("name googleName googlePicture")
    .lean<Array<{ _id: Types.ObjectId; name: string; googleName?: string; googlePicture?: string }>>();
  return new Map(users.map((user) => [String(user._id), {
    name: googleProfileName(user.googleName) || user.name?.trim() || "Organizador",
    picture: googleProfilePicture(user.googlePicture) || null,
  }]));
}
