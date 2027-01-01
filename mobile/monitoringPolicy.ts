// Fail closed unless a reviewed release explicitly approves a distinct production project.
// The native app identity and binary version must match; old OTA runtimes cannot opt in.
export type MonitoringApproval={approval:boolean;projectId:string|null;expectedHost:string|null;version:string;build:string;package:string}
export function productionMonitoringDsn(config:MonitoringApproval,requested:string|undefined,dsn:string|undefined,identity:{package:string|null;version:string|null;build:string|null}):string|null {
 if(requested!=='1'||config.approval!==true||!dsn||!config.projectId||!config.expectedHost)return null
 if(identity.package!==config.package||identity.version!==config.version||identity.build!==config.build)return null
 if(config.package!=='com.cyientconnect.mobile.pilot'||config.projectId==='4512701686677504')return null
 if(!/^o\d+\.ingest\.us\.sentry\.io$/.test(config.expectedHost)||!/^\d+$/.test(config.projectId))return null
 try{
  const u=new URL(dsn)
  if(u.protocol!=='https:'||u.host!==config.expectedHost||u.pathname!=='/'+config.projectId||!/^([a-f0-9]{32})$/i.test(u.username)||u.password||u.search||u.hash)return null
  return dsn
 }catch{return null}
}
