import TicketWorkerHealthDB from "@/models/TicketWorkerHealthDB";
type Worker="marketplace"|"notices"|"refunds"|"waitlist";
/** Health writes are best effort; they never undo provider or inventory operations. */
export async function recordTicketWorker(worker:Worker,outcome:string,success:boolean){
 const now=new Date();
 try{await TicketWorkerHealthDB.updateOne({_id:worker},{$set:{lastRunAt:now,lastOutcome:outcome,...(success?{lastSuccessAt:now}:{lastFailureAt:now})}},{upsert:true});}
 catch{console.error("Ticket worker health unavailable",worker);}
}
export function workerHealthStatus(enabled:boolean,lastRunAt:Date|null|undefined,lastSuccessAt:Date|null|undefined,outcome:string|undefined,now=Date.now()){
 if(!enabled)return "Desativado";
 if(!lastRunAt)return "Sem execução registrada";
 if(now-lastRunAt.getTime()>20*60000)return "Agendador sem execução recente";
 if(!lastSuccessAt||lastSuccessAt<lastRunAt)return "Atenção: "+(outcome??"falha");
 return "Executado recentemente";
}
