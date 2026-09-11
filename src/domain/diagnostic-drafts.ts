import type { UUID } from './models';
export type DiagnosticDraft={difficulties:string;adjustments:string;dirty:boolean;operationId:UUID;baseUpdatedAt:string|null};
export function diagnosticDraftKey(userId:string,planId:string,start:string,end:string,timeZone='America/Fortaleza'){return`${userId}|${planId}|${start}|${end}|${timeZone}`;}
export function reconcileConfirmedDraft(current:DiagnosticDraft,sent:DiagnosticDraft,confirmed:{difficulties:string;adjustments:string;updatedAt:string}){
 const matches=confirmed.difficulties===sent.difficulties&&confirmed.adjustments===sent.adjustments;
 if(matches&&current.operationId===sent.operationId)return{clean:true,draft:{...confirmed,dirty:false,operationId:current.operationId,baseUpdatedAt:confirmed.updatedAt}};
 return{clean:false,draft:{...current,dirty:true,baseUpdatedAt:confirmed.updatedAt}};
}
