import {z} from 'zod'
import {uuid} from './operations.ts'
export const oversightRoles=['school_coordinator','regional_manager'] as const
export const isOversight=(role:string)=>oversightRoles.some(r=>r===role)
export const curriculumInput=z.object({id:uuid.optional(),schoolId:uuid,classId:uuid,year:z.number().int().min(2000).max(2099),title:z.string().trim().min(1).max(150),objective:z.string().max(1000),minutes:z.number().int().min(1).max(1440),sequence:z.number().int().min(1).max(999),archived:z.boolean().optional(),updatedAt:z.string().optional()}).refine(x=>!x.id||!!x.updatedAt)
export const advanceInput=z.object({id:uuid,status:z.enum(['in_progress','completed']),sessionId:uuid.nullable()}).refine(x=>x.status==='completed'?!!x.sessionId:!x.sessionId)
export const oversightInput=z.object({id:uuid.optional(),region:z.string().trim().min(1).max(120),role:z.enum(oversightRoles),schools:z.array(uuid).min(1).max(200),active:z.boolean(),name:z.string().trim().max(150).optional(),email:z.string().trim().email().max(254).optional()}).refine(x=>new Set(x.schools).size===x.schools.length&&(x.role!=='school_coordinator'||x.schools.length===1)&& (!!x.id||!!x.name&&!!x.email))
export type Topic={id:string;school_id:string;class_id:string;academic_year:number;title:string;objective:string;planned_minutes:number;sequence_no:number;status:'planned'|'in_progress'|'completed';evidence_session_id:string|null;completed_at:string|null;archived:boolean;updated_at:string}
export type Metrics={students:number;classes:number;trainers:number;sessions:number;minutes:number;present:number;marks:number;open_issues:number;overdue_issues:number;low_stock:number;curriculum_total:number;curriculum_completed:number}
export type Summary={school_id:string;school_name:string;metrics:Metrics}
export type Snapshot=Summary&{id:string;frequency:'weekly'|'monthly';from_day:string;to_day:string;generated_at:string}
export type Oversight={id:string;full_name:string;email:string;role:typeof oversightRoles[number];is_active:boolean;schools:string[];regionScope?:string|null;canApprove?:boolean}
// QR carries only an opaque asset identifier. Never follow a scanned URL or accept a school from the label.
export const assetQr=(id:string)=>'cyient:asset:'+uuid.parse(id)
export function parseAssetQr(value:string){if(typeof value!=='string'||!value.startsWith('cyient:asset:')||value.length>60)throw new Error('This is not a CYIENT asset label.');return uuid.parse(value.slice('cyient:asset:'.length))}
