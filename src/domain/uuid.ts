import type { UUID } from './models';

/** RFC 4122 v4 UUID using platform entropy when available and a portable fallback. */
export function createUuid(randomValues?: (bytes:Uint8Array)=>Uint8Array):UUID {
  if(!randomValues && globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID() as UUID;
  const bytes=new Uint8Array(16);
  const fill=randomValues??globalThis.crypto?.getRandomValues?.bind(globalThis.crypto);
  if(fill)fill(bytes); else for(let index=0;index<bytes.length;index++)bytes[index]=Math.floor(Math.random()*256);
  bytes[6]=(bytes[6]&0x0f)|0x40; bytes[8]=(bytes[8]&0x3f)|0x80;
  const hex=[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}` as UUID;
}
