import { googleProfilePicture } from "@/lib/google-profile";
import { managedProfilePhoto } from "@/lib/profile-photo";
import UserDB from "@/models/UserDB";
import GuestAccountDB from "@/models/GuestAccountDB";
type Role="organizer"|"guest";
type Account={_id?:unknown;login?:string|null;email?:string|null;emailVerified?:boolean;emailVerifiedAt?:Date|null;googlePicture?:string|null;profilePicture?:string|null;profilePictureUpdatedAt?:Date|null};
function verifiedEmail(role:Role,a:Account){return (role==="organizer"?(a.emailVerifiedAt?a.login:null):(a.emailVerified===true?a.email:null))?.trim().toLowerCase()||null;}
function custom(a?:Account|null){return a?.profilePicture&&managedProfilePhoto(a.profilePicture,String(a._id))?{url:a.profilePicture,at:a.profilePictureUpdatedAt?.getTime()||0}:null;}
export function chooseProfilePicture(own:Account,other?:Account|null){
 const a=custom(own),b=custom(other);
 if(a||b)return a&&(!b||a.at>=b.at)?a.url:b!.url;
 return googleProfilePicture(own.googlePicture)||googleProfilePicture(other?.googlePicture)||null;
}
export async function resolveProfilePictures(role:Role,accounts:Account[]){
 const emails=[...new Set(accounts.map(a=>verifiedEmail(role,a)).filter((e):e is string=>Boolean(e)))];
 const fields="profilePicture profilePictureUpdatedAt googlePicture email emailVerified login emailVerifiedAt";
 const others:Account[]=emails.length?(role==="organizer"?await GuestAccountDB.find({email:{$in:emails},emailVerified:true,active:{$ne:false}}).select(fields).lean<Account[]>():await UserDB.find({role:"organizer",login:{$in:emails},emailVerifiedAt:{$type:"date"},active:true}).select(fields).lean<Account[]>()):[];
 const map=new Map(others.map(a=>[verifiedEmail(role==="organizer"?"guest":"organizer",a),a]));
 return new Map(accounts.map(a=>[String(a._id),chooseProfilePicture(a,map.get(verifiedEmail(role,a)))]));
}
export async function resolveProfilePicture(role:Role,account:Account|null|undefined){return account?(await resolveProfilePictures(role,[account])).get(String(account._id))??null:null;}
