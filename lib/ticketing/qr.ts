import QRCode from "qrcode";
/** Standards-based QR generation; force byte mode for compatibility with the original reference. */
export function ticketQr(token:string):boolean[][]{
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error("Invalid ticket token");
 const {modules}=QRCode.create([{data:new TextEncoder().encode(token),mode:"byte"}],{version:3,errorCorrectionLevel:"L",maskPattern:0});
 return Array.from({length:modules.size},(_,row)=>Array.from({length:modules.size},(_,col)=>Boolean(modules.get(row,col))));
}
