"use client";
import {useState,type ReactNode} from "react";
import {AppInput} from "./fields";
import {AppButton} from "./app-button";
import {Pagination,InlineMessage} from "./composition";
import styles from "./foundation.module.css";
type Column<T>={key:string;label:string;cell:(row:T)=>ReactNode;sortValue?:(row:T)=>string|number};
type Props<T>={rows:readonly T[];columns:readonly Column<T>[];rowKey:(row:T)=>string;searchText:(row:T)=>string;label:string;loading?:boolean;error?:string;onRetry?:()=>void;onOpen?:(row:T)=>void;pageSize?:number};
// Client-side bounded collections only. Large datasets must use server cursor
// pagination and URL filters through a separate controlled adapter.
export function DataTable<T>({rows,columns,rowKey,searchText,label,loading,error,onRetry,onOpen,pageSize=5}:Props<T>){
 const [q,setQ]=useState(""),[page,setPage]=useState(1),[sort,setSort]=useState<{key:string;asc:boolean}|null>(null);
 const size=Math.max(1,Math.min(50,Math.trunc(pageSize)||5));
 const filtered=rows.filter(row=>searchText(row).toLocaleLowerCase("pt-BR").includes(q.trim().toLocaleLowerCase("pt-BR")));
 const col=columns.find(c=>c.key===sort?.key);
 if(col?.sortValue&&sort){const get=col.sortValue;filtered.sort((a,b)=>{const x=get(a),y=get(b);return (typeof x==="number"&&typeof y==="number"?x-y:String(x).localeCompare(String(y),"pt-BR"))*(sort.asc?1:-1);});}
 const totalPages=Math.max(1,Math.ceil(filtered.length/size)),current=Math.min(page,totalPages),visible=filtered.slice((current-1)*size,current*size);
 function order(key:string){setSort(prev=>({key,asc:prev?.key===key?!prev.asc:true}));setPage(1);}
 return <div className={styles.stack} aria-busy={loading||undefined}>
  <AppInput label={"Buscar "+label} type="search" value={q} onChange={e=>{setQ(e.currentTarget.value);setPage(1);}}/>
  {loading?<p role="status">Carregando registros…</p>:error?<><InlineMessage tone="danger">{error}</InlineMessage>{onRetry&&<AppButton onClick={onRetry}>Tentar novamente</AppButton>}</>:!visible.length?<div className={styles.empty}><p>{q?"Nenhum resultado encontrado.":"Nenhum registro cadastrado."}</p>{q&&<AppButton variant="secondary" onClick={()=>{setQ("");setPage(1);}}>Limpar busca</AppButton>}</div>:<>
   <div className={styles.tableScroll}><table className={styles.table}><caption className={styles.srOnly}>{label}</caption><thead><tr>{columns.map(c=><th scope="col" key={c.key} aria-sort={sort?.key===c.key?sort.asc?"ascending":"descending":undefined}>{c.sortValue?<AppButton variant="secondary" onClick={()=>order(c.key)}>{c.label}{sort?.key===c.key?(sort.asc?" ↑":" ↓"):""}</AppButton>:c.label}</th>)}{onOpen&&<th scope="col">Ações</th>}</tr></thead><tbody>{visible.map(row=><tr key={rowKey(row)}>{columns.map(c=><td key={c.key}>{c.cell(row)}</td>)}{onOpen&&<td><AppButton variant="secondary" onClick={()=>onOpen(row)}>Abrir</AppButton></td>}</tr>)}</tbody></table></div>
   <div className={styles.mobileCards}>{columns.some(c=>c.sortValue)&&<div className={styles.row}>{columns.filter(c=>c.sortValue).map(c=><AppButton key={c.key} variant="secondary" onClick={()=>order(c.key)}>Ordenar por {c.label}{sort?.key===c.key?(sort.asc?" ↑":" ↓"):""}</AppButton>)}</div>}{visible.map(row=><article className={styles.record} key={rowKey(row)}><dl>{columns.map(c=><div key={c.key}><dt>{c.label}</dt><dd>{c.cell(row)}</dd></div>)}</dl>{onOpen&&<AppButton variant="secondary" onClick={()=>onOpen(row)}>Abrir registro</AppButton>}</article>)}</div>
   <Pagination page={current} totalPages={totalPages} onChange={setPage}/>
  </>}
 </div>;
}
