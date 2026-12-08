import {CheckCircle,Clock,Info,XCircle,MinusCircle} from "lucide-react";
import {statusPresentation,type StatusDomain} from "./status-map";
import styles from "./foundation.module.css";
const icons={success:CheckCircle,warning:Clock,info:Info,danger:XCircle,neutral:MinusCircle};
export function StatusPill({domain,status}:{domain:StatusDomain;status:string}){
 const [tone,label]=statusPresentation(domain,status);
 const Icon=icons[tone as keyof typeof icons]??MinusCircle;
 return <span className={[styles.pill,styles[tone]].join(" ")}><Icon size={16} aria-hidden="true"/>{label}</span>;
}
