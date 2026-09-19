import type { UUID } from './models';
import type { TcegoTransverseCategory } from './tcego-plan';
export type TransverseRegistrationContext={blockId:UUID|null;date:string;category:TcegoTransverseCategory;remainingSeconds:number|null;minutes:string;note:string};
export function linkedTransverseContext(block:{id:UUID;plannedStudyDate:string;transverseCategory:TcegoTransverseCategory;plannedDurationSeconds:number;actualDurationSeconds:number}):TransverseRegistrationContext{return{blockId:block.id,date:block.plannedStudyDate,category:block.transverseCategory,remainingSeconds:Math.max(0,block.plannedDurationSeconds-block.actualDurationSeconds),minutes:'',note:''}}
export function continueTransverseContext(context:TransverseRegistrationContext,actualDurationSeconds:number):TransverseRegistrationContext{return{...context,remainingSeconds:context.remainingSeconds===null?null:Math.max(0,context.remainingSeconds-actualDurationSeconds),minutes:'',note:''}}
export function unlinkedTransverseContext(today:string):TransverseRegistrationContext{return{blockId:null,date:today,category:'TEST',remainingSeconds:null,minutes:'',note:''}}
