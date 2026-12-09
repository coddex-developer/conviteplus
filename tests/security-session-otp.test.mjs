import { test } from "vitest";
import assert from "node:assert/strict";
import { importSecurityModule as load } from "./helpers/security-module-vitest.mjs";
test("new sessions enforce role-specific expiry and safe cookie flags",async()=>{
 const rows=[],cookies=[],filters=[];
 const api=await load("lib/session.ts",{"@/lib/mongodb":async()=>{},"@/models/SessionDB":{
  create:async row=>rows.push(row),
  findOne:filter=>{filters.push(filter);return {select:()=>({lean:async()=>null})};},
  deleteOne:async filter=>filters.push(filter)
 }});
 const response={cookies:{set:(...args)=>cookies.push(args)}};
 const previous=process.env.NODE_ENV;
 try{
  process.env.NODE_ENV="production";
  for(const [role,seconds] of [["admin",7200],["organizer",28800],["guest",28800]]){
   const before=Date.now();
   await api.issueSession(response,role,"actor");
   const row=rows.at(-1),[name,token,options]=cookies.at(-1);
   assert.equal(name,"conviteplus_"+role+"_session");
   assert.match(token,/^[A-Za-z0-9_-]{43}$/);
   assert.match(row.tokenHash,/^[a-f0-9]{64}$/);
   assert.notEqual(row.tokenHash,token);
   assert.equal(row.role,role);
   assert.ok(row.expiresAt.getTime()>=before+seconds*1000);
   assert.ok(row.expiresAt.getTime()<=Date.now()+seconds*1000);
   assert.deepEqual(options,{httpOnly:true,secure:true,sameSite:role==="admin"?"strict":"lax",path:"/",maxAge:seconds});
   await api.readSession({get:()=>({value:token})},role);
   assert.equal(filters.at(-1).role,role);
   assert.ok(filters.at(-1).expiresAt.$gt instanceof Date);
   await api.endSession({cookies:{get:()=>({value:token})}},response,role);
   assert.deepEqual(filters.at(-1),{tokenHash:row.tokenHash,role});
   assert.equal(cookies.at(-1)[2].maxAge,0);
  }
  const count=filters.length;
  await api.readSession({get:()=>({value:"invalid"})},"admin");
  assert.equal(filters.length,count);
 }finally{if(previous===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=previous;}
});
test("admin authentication rejects either wrong credential and inactive users",async()=>{
 let queries=0,active=true;
 const api=await load("lib/admin-auth.ts",{"next/headers":{},"next/server":{},"react":{cache:fn=>fn},"@/lib/mongodb":async()=>{},"@/lib/session":{},"@/models/AdminMfaDB":{},"@/models/UserDB":{
  init:async()=>{},findOneAndUpdate:()=>{queries++;return {select:async()=>({_id:"actor",active})};}
 }});
 const previous={ADMIN_USERNAME:process.env.ADMIN_USERNAME,ADMIN_PASSWORD:process.env.ADMIN_PASSWORD};
 try{
  process.env.ADMIN_USERNAME="synthetic@example.invalid";process.env.ADMIN_PASSWORD="synthetic-password";
  for(const [user,pass] of [
   ["wrong","synthetic-password"],["synthetic@example.invalid","wrong"],["",""],
   ["synthetic@example.invalid\0","synthetic-password"],["synthetic@example.invalid","synthetic-password\0"],
   ["synthetic@example.invalid","synthetic-passwor"],["synthetic@example.invalid","synthetic-password-extra"],
  ])assert.equal(await api.authenticateAdmin(user,pass),null);
  assert.equal(queries,0);
  assert.deepEqual(await api.authenticateAdmin("synthetic@example.invalid","synthetic-password"),{id:"actor"});
  active=false;
  assert.equal(await api.authenticateAdmin("synthetic@example.invalid","synthetic-password"),null);
  delete process.env.ADMIN_PASSWORD;
  await assert.rejects(api.authenticateAdmin("x","y"),api.AdminAuthConfigurationError);
 }finally{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test("admin credentials preserve Unicode and enforce the login limits without prefix or padding collisions",async()=>{
 let queries=0;
 const api=await load("lib/admin-auth.ts",{"next/headers":{},"next/server":{},"react":{cache:fn=>fn},"@/lib/mongodb":async()=>{},"@/lib/session":{},"@/models/AdminMfaDB":{},"@/models/UserDB":{
  init:async()=>{},findOneAndUpdate:()=>{queries++;return {select:async()=>({_id:"actor",active:true})};}
 }});
 const previous={ADMIN_USERNAME:process.env.ADMIN_USERNAME,ADMIN_PASSWORD:process.env.ADMIN_PASSWORD};
 try{
  for(const [user,pass] of [["administrador-ação-🔐","漢字-ação-🔑"],["usuário","\ufffd"],["é".repeat(148)+"🔑","漢".repeat(510)+"🔐"]]){
   process.env.ADMIN_USERNAME=user;process.env.ADMIN_PASSWORD=pass;
   const before=queries;
   for(const [wrongUser,wrongPass] of [[user+"\0",pass],[user,pass+"\0"],[user,pass.slice(0,-1)],[user,pass+"x"],[user,"\ud800"]]){
    assert.equal(await api.authenticateAdmin(wrongUser,wrongPass),null);
   }
   assert.equal(queries,before,"invalid inputs must not reach the administrative account");
   assert.deepEqual(await api.authenticateAdmin(user,pass),{id:"actor"});
  }
  const before=queries;
  process.env.ADMIN_USERNAME="u".repeat(151);process.env.ADMIN_PASSWORD="valid";
  await assert.rejects(api.authenticateAdmin("u".repeat(150),"valid"),api.AdminAuthConfigurationError);
  process.env.ADMIN_USERNAME="valid";process.env.ADMIN_PASSWORD="p".repeat(513);
  await assert.rejects(api.authenticateAdmin("valid","p".repeat(512)),api.AdminAuthConfigurationError);
  assert.equal(queries,before);
 }finally{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
test("OTP delivery errors revoke pending codes without logging or returning provider details",async()=>{
 const updates=[],logs=[];
 const model={findOne:()=>({sort(){return this;},select(){return this;},lean:async()=>null,then(resolve){return Promise.resolve(null).then(resolve);}}),find:()=>({sort(){return this;},select(){return this;},lean:async()=>[]}),countDocuments:async()=>0,create:async()=>({_id:"pending"}),updateOne:async(...args)=>updates.push(args)};
 const api=await load("lib/guest-otp.ts",{"@/lib/mongodb":async()=>{},"@/lib/admin-settings":{getAdminSettingsRecord:async()=>({}),getSmtpSettings:async()=>({})},"@/lib/email-variables":{resolvePublicAppUrl:()=>"https://example.invalid"},"@/lib/smtp":{isSmtpConfigured:()=>true,sendNotificationEmail:async()=>{throw Error("synthetic recipient and provider secret");}},"@/models/GuestOtpDB":model});
 const previous=process.env.JWT_SECRET,old=console.error;
 try{
  process.env.JWT_SECRET="synthetic-test-only-secret-1234567890";
  console.error=(...args)=>logs.push(args);
  for(const request of [()=>api.requestOtp("fixture@example.invalid","login"),()=>api.requestRsvpOtp("fixture@example.invalid","event")]){
   const result=await request();
   assert.deepEqual(result,{ok:false,message:"Não foi possível enviar o código. Tente novamente.",status:502});
  }
  assert.deepEqual(logs,[["OTP_DELIVERY_FAILED"],["RSVP_OTP_DELIVERY_FAILED"]]);
  assert.equal(updates.length,2);
  for(const [filter,update] of updates){assert.deepEqual(filter,{_id:"pending",consumedAt:null});assert.ok(update.$set.consumedAt instanceof Date);}
 }finally{console.error=old;if(previous===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=previous;}
});
