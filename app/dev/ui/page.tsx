import {connection} from "next/server";
import {notFound} from "next/navigation";
import {FoundationCatalog} from "./foundation-catalog";
export const metadata={title:"Catálogo de UI | ConvitePlus",robots:{index:false,follow:false}};
export default async function UiCatalogPage(){
 await connection();
 // Production is always denied; only development or Vercel preview/isolated CI.
 if(process.env.VERCEL_ENV==="production"||(process.env.NODE_ENV==="production"&&process.env.VERCEL_ENV!=="preview"))notFound();
 return <FoundationCatalog/>;
}
