import sharp from "sharp";
import {geometry,factor,type Presentation} from "@/lib/brand-presentation";
const transparent={r:0,g:0,b:0,alpha:0};
export async function renderBrand(bytes:Buffer,p:Presentation){
  const src=await sharp(bytes,{limitInputPixels:24000000,failOn:"warning",animated:false}).rotate().resize({width:1024,height:1024,fit:"inside",withoutEnlargement:true}).ensureAlpha().png().toBuffer({resolveWithObject:true});
  const sw=src.info.width,sh=src.info.height,g=geometry(p,sw,sh);
  const left=Math.max(0,Math.min(g.w-1,Math.round(g.x))),top=Math.max(0,Math.min(g.h-1,Math.round(g.y)));
  const right=Math.max(left+1,Math.min(g.w,Math.round(g.x+g.iw))),bottom=Math.max(top+1,Math.min(g.h,Math.round(g.y+g.ih)));
  const sx=Math.max(0,Math.min(sw-1,Math.floor((left-g.x)/g.iw*sw))),sy=Math.max(0,Math.min(sh-1,Math.floor((top-g.y)/g.ih*sh)));
  const ex=Math.max(sx+1,Math.min(sw,Math.ceil((right-g.x)/g.iw*sw))),ey=Math.max(sy+1,Math.min(sh,Math.ceil((bottom-g.y)/g.ih*sh)));
  const image=await sharp(src.data).extract({left:sx,top:sy,width:ex-sx,height:ey-sy}).resize(right-left,bottom-top,{fit:"fill"}).png().toBuffer();
  const frame=await sharp({create:{width:g.w,height:g.h,channels:4,background:p.background==="transparent"?transparent:p.background}}).composite([{input:image,left,top}]).png().toBuffer();
  const mask=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+g.w+'" height="'+g.h+'"><rect width="'+g.w+'" height="'+g.h+'" rx="'+g.r+'" fill="white"/></svg>');
  const masked=await sharp(frame).ensureAlpha().composite([{input:mask,blend:"dest-in"}]).png().toBuffer();
  const scaled=await sharp(masked).resize(Math.max(1,Math.round(g.w*factor(p.size))),Math.max(1,Math.round(g.h*factor(p.size)))).png().toBuffer();
  const full=await sharp({create:{width:g.w,height:g.h,channels:4,background:transparent}}).composite([{input:scaled,gravity:"centre"}]).png().toBuffer();
  const icon=await sharp(full).resize(384,384,{fit:"contain",background:transparent}).png().toBuffer();
  const email=await sharp(full).resize(384,192,{fit:"contain",background:transparent}).png().toBuffer();
  const data=(buffer:Buffer)=>"data:image/png;base64,"+buffer.toString("base64");
  return {full:data(full),icon:data(icon),email:data(email)};
}
