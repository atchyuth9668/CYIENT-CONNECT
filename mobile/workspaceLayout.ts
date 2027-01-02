import {isRouteAvailable,rootTabs,type Phase2Capabilities,type Role,type Route} from './navigation.ts'
export type WorkspaceGroup={title:string;routes:Route[]}
const groups:WorkspaceGroup[]=[
 {title:'School operations',routes:['Trainers','Providers','SchoolAccess','AdminAttendance','AdminStudents','Progression','Roster','Schools','Sessions','Reports','Scorecards']},
 {title:'Learning & lab',routes:['Curriculum','Assessments','Inventory']},
 {title:'Attendance & leave',routes:['Approvals','Leave','Regularization']},
]
export function workspaceGroups(role:Role,capabilities:Phase2Capabilities|null|undefined,query:string,labels:Record<Route,string>):WorkspaceGroup[]{
 const term=query.trim().toLocaleLowerCase()
 const tabs=rootTabs(role)
 return groups.map(group=>({title:group.title,routes:group.routes.filter(r=>isRouteAvailable(role,r,capabilities)&&!tabs.includes(r)&&(!term||labels[r].toLocaleLowerCase().includes(term)||group.title.toLocaleLowerCase().includes(term)))})).filter(group=>group.routes.length>0)
}
export function actionColumns(width:number,fontScale:number,count:number){
 return Math.max(1,Math.min(count,width<345||fontScale>=1.3?2:4))
}
export function splitRows<T>(items:T[],columns:number):T[][]{
 const size=Math.max(1,Math.floor(columns))
 return Array.from({length:Math.ceil(items.length/size)},(_,i)=>items.slice(i*size,(i+1)*size))
}
