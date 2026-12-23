import type {OverviewData} from './overview.ts'
export type WorkItem={key:string;label:string;count:number;href:string;priority:'attention'|'normal'}
export function buildWorkQueue(d:OverviewData):WorkItem[]{
 const items:WorkItem[]=[]
 const add=(key:string,label:string,count:number,href:string,priority:WorkItem['priority']='normal')=>{if(count>0)items.push({key,label,count,href,priority})}
 if(d.role==='admin'){
  add('leave','Leave requests to review',d.approvals.leave,'/dashboard/leave','attention')
  add('regularization','Attendance regularizations to review',d.approvals.regularization,'/dashboard/attendance?tab=requests','attention')
  add('issues','Issues awaiting review',d.approvals.issues,'/dashboard/issues?review=1','attention')
 }else if(d.role==='trainer'){
  add('leave','Pending leave requests',d.approvals.leave,'/dashboard/leave')
  add('regularization','Pending regularizations',d.approvals.regularization,'/dashboard/attendance')
  add('review','Issues awaiting review',d.approvals.issues,'/dashboard/issues?review=1','attention')
 }else add('repair','Issues awaiting repair',d.issues.awaitingRepair,'/dashboard/issues?repair=1','attention')
 add('open','Open issues',d.issues.open,'/dashboard/issues?open=1')
 return items
}
