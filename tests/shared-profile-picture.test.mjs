import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
const a="123456789012345678901234",b="123456789012345678901235";
const photo=id=>"https://res.cloudinary.com/demo/image/upload/v1/conviteplus/profiles/"+id+"/12345678-abcd-4321-abcd-123456789012.jpg";
const org={_id:a,login:"user@example.com",emailVerifiedAt:new Date(),profilePicture:photo(a),profilePictureUpdatedAt:new Date(1000)};
const guest={_id:b,email:"user@example.com",emailVerified:true,profilePicture:photo(b),profilePictureUpdatedAt:new Date(2000)};
let lookups=0;
const query=rows=>({select:()=>({lean:async()=>rows})});
const deps={"@/lib/google-profile":{googleProfilePicture:v=>v||""},"@/lib/profile-photo":{managedProfilePhoto:(url,id)=>url===photo(id)?{}:null},"@/models/UserDB":{default:{find:filter=>{lookups++;assert.equal(filter.role,"organizer");assert.equal(filter.emailVerifiedAt.$type,"date");return query([org]);}}},"@/models/GuestAccountDB":{default:{find:filter=>{lookups++;assert.equal(filter.emailVerified,true);return query([guest]);}}}};
const {outputText}=ts.transpileModule(readFileSync(new URL("../lib/shared-profile-picture.ts",import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const mod={exports:{}};Function("require","module","exports",outputText)(name=>deps[name],mod,mod.exports);
const {resolveProfilePicture}=mod.exports;
test("verified matching accounts use the latest custom photo in both directions",async()=>{
 assert.equal(await resolveProfilePicture("organizer",org),photo(b));
 assert.equal(await resolveProfilePicture("guest",guest),photo(b));
});
test("unverified identity does not look up the other account",async()=>{
 const before=lookups;
 assert.equal(await resolveProfilePicture("guest",{...guest,emailVerified:false,profilePicture:null}),null);
 assert.equal(lookups,before);
});
test("different email does not inherit the other account picture",async()=>{
 assert.equal(await resolveProfilePicture("guest",{...guest,email:"other@example.com",profilePicture:null}),null);
});
