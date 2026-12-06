/** Validate the CRC-16/CCITT-FALSE checksum of a bank-issued Pix BR Code.
 * This checks integrity, not the identity of the beneficiary or payment status.
 */
export function validPixCopyPaste(value: string): boolean {
  if (!/^000201[\x20-\x7e]+6304[0-9a-fA-F]{4}$/.test(value) || value.length > 512) return false;
  const body = value.slice(0,-4);
  let crc=0xffff;
  for(let i=0;i<body.length;i++){
    crc ^= body.charCodeAt(i)<<8;
    for(let bit=0;bit<8;bit++)crc=((crc&0x8000)?(crc<<1)^0x1021:crc<<1)&0xffff;
  }
  return crc.toString(16).padStart(4,"0").toUpperCase()===value.slice(-4).toUpperCase();
}
