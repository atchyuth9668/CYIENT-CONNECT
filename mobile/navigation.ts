export type Role='admin'|'trainer'|'service_provider'|'school_coordinator'|'regional_manager'
export type Route='Home'|'Attendance'|'Sessions'|'Issues'|'More'|'Inbox'|'Profile'|'Leave'|'Regularization'|'Inventory'|'Curriculum'|'Assessments'|'Schools'|'Reports'|'Settings'|'Roster'|'Security'|'Trainers'|'Providers'|'AdminAttendance'|'AdminStudents'|'SchoolAccess'|'Progression'|'Updates'|'Approvals'|'Scorecards'
// Server-advertised availability is distinct from authorization. Missing or malformed
// capabilities fail closed, while existing roles retain all established screens.
export type Phase2Capabilities={approvals?:boolean;scorecards?:boolean;regionalScope?:boolean;regionalApprovals?:boolean;reportEmail?:boolean}
export function isRouteAvailable(role:Role,route:Route,capabilities?:Phase2Capabilities|null){
 if(!roleRoutes(role).includes(route))return false
 if(route==='Approvals')return capabilities?.approvals===true
 if(route==='Scorecards')return capabilities?.scorecards===true
 return true
}
export const rootTabs=(role:Role):Route[]=>role==='trainer'?['Home','Attendance','Sessions','Issues','More']:role==='admin'?['Home','Schools','Issues','Reports','More']:role==='service_provider'?['Home','Issues','Inbox','More']:['Home','Reports','Inbox','More']
export const roleRoutes=(role:Role):Route[]=>[...rootTabs(role),...(['admin','trainer'].includes(role)?['Leave','Regularization','Inventory','Curriculum','Assessments'] as Route[]:[]),...role==='trainer'?['Roster'] as Route[]:[],...role==='admin'?['Trainers','Providers','AdminAttendance','AdminStudents','SchoolAccess','Progression','Sessions','Approvals','Scorecards'] as Route[]:[],...role==='regional_manager'?['Approvals'] as Route[]:[], 'Inbox','Profile','Security','Settings','Updates']

// Deep links contain route names only: no record identifiers, tokens or PII.
export function routeFromLink(url:string,role:Role):Route|null{
 const match=/^cyientconnect:\/\/screen\/([A-Za-z]+)\/?$/i.exec(url)
 if(!match)return null
 return roleRoutes(role).find(r=>r.toLowerCase()===match[1].toLowerCase())||null
}
export function pushRoute(history:Route[],current:Route,next:Route,role:Role):Route[]{
 if(!roleRoutes(role).includes(next)||next===current)return history
 return [...history,current].slice(-30)
}
export function popRoute(history:Route[],role:Role):{route:Route;history:Route[]}{
 const valid=history.filter(r=>roleRoutes(role).includes(r))
 return {route:valid.at(-1)||'Home',history:valid.slice(0,-1)}
}
