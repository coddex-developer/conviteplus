import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { readUnsubscribeToken } from "@/lib/notifications/unsubscribe";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import UserDB from "@/models/UserDB";
const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const page=(body:string)=>new NextResponse('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Preferências ConvitePlus</title><body style="font-family:Arial;max-width:480px;margin:12vh auto;padding:20px">'+body+'</body></html>',{headers});
export async function GET(request:NextRequest){
 const token=request.nextUrl.searchParams.get("token")??"";
 if(!/^[a-f0-9]{24}\.[a-f0-9]{64}$/i.test(token))return page("<h1>Link inválido</h1>");
 return page('<h1>Preferências de e-mail</h1><p>Deseja deixar de receber lembretes comerciais? Avisos essenciais continuam disponíveis.</p><form method="post"><input type="hidden" name="token" value="'+token+'"><button type="submit">Confirmar descadastro</button></form>');
}
export async function POST(request:NextRequest){
 try{
 const form=await request.formData();const userId=readUnsubscribeToken(String(form.get("token")??""));
 if(userId){await dbConnect();await UserDB.updateOne({_id:userId,role:"organizer"},{$set:{marketingOptOutAt:new Date()}},{timestamps:false});
 await NotificationOutboxDB.updateMany({recipientUserId:userId,category:"commercial",status:"scheduled"},{$set:{status:"suppressed",reason:"Destinatário descadastrado"}});}
 return page("<h1>Preferência registrada</h1><p>Se o link era válido, os lembretes comerciais foram desativados.</p>");
 }catch{return page("<h1>Não foi possível registrar a preferência</h1><p>Tente novamente mais tarde.</p>");}
}
