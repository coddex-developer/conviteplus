import {Suspense} from "react";
import {connection} from "next/server";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {FoundationCatalog} from "./foundation-catalog";
import {parseTheme,THEME_COOKIE} from "@/components/ui/foundation/theme";
export const metadata={title:"Catálogo de UI | ConvitePlus",robots:{index:false,follow:false}};

async function CatalogContent(){
 await connection();
 // Never expose catalog content in production. Read runtime environment
 // inside the request boundary, rather than freezing a build-time value.
 if(process.env.VERCEL_ENV==="production"||(process.env.NODE_ENV==="production"&&process.env.VERCEL_ENV!=="preview"))notFound();
 const theme=parseTheme((await cookies()).get(THEME_COOKIE)?.value);
 return <FoundationCatalog initialTheme={theme}/>;
}
export default function UiCatalogPage(){
 return <Suspense fallback={<p role="status" style={{padding:"1rem"}}>Carregando catálogo…</p>}><CatalogContent/></Suspense>;
}
