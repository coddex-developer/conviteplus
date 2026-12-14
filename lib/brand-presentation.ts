import {z} from "zod";
export const DEFAULT_BRAND_NAME = "ConvitePlus";
export const brandNameSchema=z.string().trim().min(1).max(60).refine(value=>Array.from(value).every(char=>char.charCodeAt(0)>=32&&char.charCodeAt(0)!==127));
export const shapes=["original","circle","square","rounded","rectangle","pill"] as const;
export const presentationSchema=z.object({name:brandNameSchema.optional(),showName:z.boolean().optional(),shape:z.enum(shapes),size:z.enum(["small","normal","large"]),fit:z.enum(["contain","cover"]),zoom:z.number().int().min(100).max(200),x:z.number().int().min(0).max(100),y:z.number().int().min(0).max(100),radius:z.number().int().min(0).max(50),background:z.string().regex(/^(transparent|#[0-9a-fA-F]{6})$/)}).strict();
export type Presentation=z.infer<typeof presentationSchema>;
export const defaults:Presentation={name:DEFAULT_BRAND_NAME,showName:false,shape:"original",size:"normal",fit:"contain",zoom:100,x:50,y:50,radius:0,background:"transparent"};
export function normalizePresentation(input:unknown){const p=presentationSchema.safeParse(input);return p.success?{...defaults,...p.data}:{...defaults};}
export const factor=(size:Presentation["size"])=>({small:.72,normal:.86,large:1})[size];
export function geometry(p:Presentation,sw:number,sh:number,max=384){
  sw=Math.max(1,sw);sh=Math.max(1,sh);
  const ratio=p.shape==="original"?Math.max(.5,Math.min(3,sw/sh)):p.shape==="rectangle"||p.shape==="pill"?2.5:1;
  const w=Math.max(1,Math.round(max*Math.min(1,ratio))),h=Math.max(1,Math.round(max*Math.min(1,1/ratio)));
  const r=p.shape==="circle"||p.shape==="pill"?Math.min(w,h)/2:p.shape==="rounded"||p.shape==="original"?Math.min(w,h)*p.radius/100:0;
  const scale=(p.fit==="cover"?Math.max(w/sw,h/sh):Math.min(w/sw,h/sh))*p.zoom/100;
  return {w,h,r,iw:sw*scale,ih:sh*scale,x:(w-sw*scale)*p.x/100,y:(h-sh*scale)*p.y/100};
}

// Fixed content values for editing a logo and simulating its appearance in either theme.
// They are not the active application's surface or status palette.
export const OPAQUE_LOGO_BACKGROUND = "#ffffff";
export const BRAND_PREVIEW_COLORS = {
  dark: { background: "#161b29", color: "#f5f6fa" },
  light: { background: "#ffffff", color: "#293046" },
} as const;
