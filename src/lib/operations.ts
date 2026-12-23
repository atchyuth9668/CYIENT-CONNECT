import {z} from 'zod'
export const assetCategories=['Robotics kits','Electronics','Computers','Tools','3D printing','Consumables','Other'] as const
export const skills=['Electronics','Programming','Mechanical design','Robotics','Problem solving','Teamwork','Lab safety'] as const
export const priorities=['low','normal','high','urgent'] as const
export type Priority=typeof priorities[number]
export const scoreLabels=['','Beginning','Developing','Competent','Proficient','Advanced']
export const PAGE_SIZE=50
export const uuid=z.string().uuid()
export const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const dt=new Date(d+'T00:00:00Z');return Number.isFinite(dt.getTime())&&dt.toISOString().slice(0,10)===d},'Invalid date')
export const assetInput=z.object({id:uuid.optional(),school_id:uuid,asset_tag:z.string().trim().min(1).max(80),name:z.string().trim().min(1).max(150),category:z.enum(assetCategories),quantity:z.number().int().min(0).max(100000),damaged:z.number().int().min(0).max(100000),minimum_stock:z.number().int().min(0).max(100000),notes:z.string().max(1000),archived:z.boolean().optional(),updated_at:z.string().optional()}).refine(r=>r.damaged<=r.quantity,'Damaged quantity cannot exceed stock').refine(r=>!r.id||!!r.updated_at,'Refresh the asset before editing')
export const assessmentInput=z.object({id:uuid,school_id:uuid,class_id:uuid,student_id:uuid,assessed_on:date,skill:z.enum(skills),score:z.number().int().min(1).max(5),remarks:z.string().max(1000)})
export const rosterRow=z.object({full_name:z.string().trim().min(1).max(150),roll_number:z.string().trim().min(1).max(50)})
export const importInput=z.object({school_id:uuid,class_id:uuid,rows:z.array(rosterRow).min(1).max(500)})
export const promotionInput=z.object({school_id:uuid,from_class_id:uuid,to_class_id:uuid,academic_year:z.number().int().min(2000).max(2100),student_ids:z.array(uuid).min(1).max(500)}).refine(r=>r.from_class_id!==r.to_class_id,'Select a different destination class').refine(r=>new Set(r.student_ids).size===r.student_ids.length,'Duplicate students')
export const triageInput=z.object({id:uuid,priority:z.enum(priorities),due_on:date.nullable(),assigned_provider_id:uuid.nullable()})
export type Asset={id:string;school_id:string;asset_tag:string;name:string;category:typeof assetCategories[number];quantity:number;damaged:number;minimum_stock:number;notes:string;archived:boolean;updated_at:string}
export type AssetHistory={id:string;changed_at:string;quantity_before:number|null;damaged_before:number|null;quantity_after:number;damaged_after:number;notes:string;archived:boolean}
export type Assessment={id:string;student_id:string;class_id:string;student_name:string;class_name:string;assessed_on:string;skill:typeof skills[number];score:number;remarks:string}
export type Promotion={id:string;student_name:string;from_class_name:string;to_class_name:string;academic_year:number;promoted_at:string}
export type InboxItem={id:string;kind:'issue'|'attendance'|'leave'|'report'|'inventory';title:string;target_id:string;created_at:string;read_at:string|null}
export type Page<T>={rows:T[];count:number;pageSize:number}
export const yearLabel=(year:number)=>year+'–'+String(year+1).slice(-2)
export function stockStatus(a:Pick<Asset,'quantity'|'damaged'|'minimum_stock'|'archived'>){return a.archived?'Archived':a.quantity-a.damaged<a.minimum_stock?'Low stock':a.damaged>0?'Needs repair':'Available'}
export function parseRosterCsv(source:string){
 if(typeof source!=='string'||source.length>150000)throw new Error('CSV exceeds 150 KB.')
 const rows:string[][]=[];let row:string[]=[],value='',quoted=false,closed=false
 const finish=()=>{row.push(value);rows.push(row);row=[];value='';closed=false}
 const input=source.replace(/^\uFEFF/,'')
 for(let i=0;i<input.length;i++){const c=input[i]
  if(quoted){if(c==='"'){if(input[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else value+=c;continue}
  if(c==='"'){if(value||closed)throw new Error('Invalid CSV quoting.');quoted=true;continue}
  if(c===','){row.push(value);value='';closed=false;continue}
  if(c==='\n'||c==='\r'){if(c==='\r'&&input[i+1]==='\n')i++;finish();continue}
  if(closed)throw new Error('Unexpected characters after a quoted field.')
  value+=c
 }
 if(quoted)throw new Error('CSV contains an unclosed quote.')
 if(row.length||value||closed)finish()
 const nonempty=rows.filter(r=>r.some(v=>v.trim()))
 const head=nonempty.shift()?.map(v=>v.trim().toLowerCase())
 if(!head||head.length!==2||!head.includes('full_name')||!head.includes('roll_number'))throw new Error('Use CSV headers full_name,roll_number.')
 const parsed=nonempty.map((r,i)=>{if(r.length!==2)throw new Error('Invalid number of columns on row '+(i+2));const result=rosterRow.safeParse({full_name:r[head.indexOf('full_name')],roll_number:r[head.indexOf('roll_number')]});if(!result.success)throw new Error('Invalid name or roll number on row '+(i+2));return result.data})
 if(!parsed.length||parsed.length>500)throw new Error('Import 1 to 500 students at a time.')
 const rolls=parsed.map(r=>r.roll_number.toLowerCase())
 if(new Set(rolls).size!==rolls.length)throw new Error('Duplicate roll numbers in the CSV.')
 return parsed
}
export function csvCell(value:unknown){let s=String(value??'');if(/^\s*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
export function toCsv(rows:unknown[][]){return rows.map(r=>r.map(csvCell).join(',')).join('\r\n')}
export function isOverdue(due:string|null|undefined,status:string,today:string){return !!due&&due<today&&!['approved','rejected','resolved','pending_teacher_approval','pending_admin_approval'].includes(status)}
