export function validTime(value:string){return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);}
export function timeError(value:string,required=false,min?:string,max?:string){
 if(!value)return required?"Selecione um horário.":"";
 if(!validTime(value))return "Informe um horário válido (HH:mm).";
 if(min&&validTime(min)&&value<min)return "Selecione um horário a partir de "+min+".";
 if(max&&validTime(max)&&value>max)return "Selecione um horário até "+max+".";
 return "";
}
