import type { UUID } from './models';
export type DiagnosticDraft={difficulties:string;adjustments:string;dirty:boolean;operationId:UUID;baseUpdatedAt:string|null};
export type DiagnosticConflict={contextKey:string;persisted:{id:UUID;difficulties:string;adjustments:string;updatedAt:string}};
export function diagnosticDraftKey(userId:string,planId:string,start:string,end:string,timeZone='America/Fortaleza'){return`${userId}|${planId}|${start}|${end}|${timeZone}`;}
export function reconcileConfirmedDraft(current:DiagnosticDraft,sent:DiagnosticDraft,confirmed:{difficulties:string;adjustments:string;updatedAt:string}){
 const matches=confirmed.difficulties===sent.difficulties&&confirmed.adjustments===sent.adjustments;
 if(matches&&current.operationId===sent.operationId)return{clean:true,draft:{...confirmed,dirty:false,operationId:current.operationId,baseUpdatedAt:confirmed.updatedAt}};
 return{clean:false,draft:{...current,dirty:true,baseUpdatedAt:confirmed.updatedAt}};
}
export function isCurrentDiagnosticContext(current:string|null,origin:string,mounted:boolean){return mounted&&current===origin;}
export function shouldInvalidateDiagnosticSnapshot(current:{start:string;end:string},next:{start:string;end:string}){return current.start!==next.start||current.end!==next.end;}
export function operationForEditedDraft(operationId:UUID,submitted:ReadonlySet<string>,create:()=>UUID){return submitted.has(operationId)?create():operationId;}
export function reconcileDiagnosticConflict(current:DiagnosticDraft,conflict:DiagnosticConflict,currentContext:string|null,kind:'LOCAL'|'MERGE'|'REMOTE',create:()=>UUID):DiagnosticDraft|null{
 if(currentContext!==conflict.contextKey)return null;
 const persisted=conflict.persisted;
 if(kind==='REMOTE')return{difficulties:persisted.difficulties,adjustments:persisted.adjustments,dirty:false,operationId:create(),baseUpdatedAt:persisted.updatedAt};
 return{difficulties:kind==='LOCAL'?current.difficulties:`${persisted.difficulties}\n${current.difficulties}`.trim(),adjustments:kind==='LOCAL'?current.adjustments:`${persisted.adjustments}\n${current.adjustments}`.trim(),dirty:true,operationId:create(),baseUpdatedAt:persisted.updatedAt};
}
