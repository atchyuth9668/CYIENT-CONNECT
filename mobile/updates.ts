export const RELEASE_REPO='atchyuth9668/CYIENT-CONNECT'
export const VERSION='2.10.0'
export type UpdateRelease={version:string;url:string;notes:string}
function parts(v:string){const m=/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v);return m?m.slice(1).map(Number):null}
export function newerVersion(candidate:string,current:string){const a=parts(candidate),b=parts(current);if(!a||!b)return false;for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];return false}
export function releaseFromGitHub(value:unknown,current=VERSION):UpdateRelease|null{
 if(!value||typeof value!=='object')return null
 const r=value as {tag_name?:unknown;draft?:unknown;prerelease?:unknown;body?:unknown;assets?:unknown}
 if(r.draft!==false||r.prerelease!==false||typeof r.tag_name!=='string'||!r.tag_name.startsWith('android-v')||!Array.isArray(r.assets))return null
 const version=r.tag_name.slice(9)
 if(!newerVersion(version,current))return null
 const asset=r.assets.find((x:unknown)=>x&&typeof x==='object'&&(x as {name?:unknown}).name==='CYIENT-Connect.apk') as {browser_download_url?:unknown}|undefined
 const expected='https://github.com/'+RELEASE_REPO+'/releases/download/'+r.tag_name+'/CYIENT-Connect.apk'
 if(asset?.browser_download_url!==expected)return null
 return {version,url:expected,notes:typeof r.body==='string'?r.body.slice(0,600):''}
}
// Retry transient transport failures only; validation runs after the successful transfer.
export async function retryTransfer<T>(operation:()=>Promise<T>,attempts=3,wait:(ms:number)=>Promise<void>=ms=>new Promise(resolve=>setTimeout(resolve,ms))):Promise<T>{
 for(let i=0;;i++){try{return await operation()}catch(e){if(i>=attempts-1)throw e;await wait(1000*(i+1))}}
}
export async function checkUpdate(current=VERSION,fetcher:typeof fetch=fetch):Promise<UpdateRelease|null>{
 try{
  const response=await retryTransfer(async()=>{
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000)
   try{const response=await fetcher('https://api.github.com/repos/'+RELEASE_REPO+'/releases/latest',{headers:{Accept:'application/vnd.github+json'},signal:ctrl.signal});if(response.status>=500||response.status===429)throw new Error('Temporary update service failure.');return response}finally{clearTimeout(timer)}
  },2)
  if(response.status===404)return null
  if(!response.ok)throw new Error('Update service unavailable.')
  return releaseFromGitHub(await response.json(),current)
 }catch{throw new Error('Unable to check for updates. Check your connection and try again.')}
}

// Only this repository's signed public Android releases are eligible.
export function updateDownloadURLs(release:UpdateRelease,current=VERSION){
 if(!newerVersion(release.version,current))throw new Error('This is not a newer app version.')
 const base='https://github.com/'+RELEASE_REPO+'/releases/download/android-v'+release.version+'/'
 if(release.url!==base+'CYIENT-Connect.apk')throw new Error('Invalid update download.')
 return {apk:release.url,checksum:base+'SHA256SUMS.txt'}
}
export function parseReleaseChecksum(input:string){
 const matches=input.trim().split(/\r?\n/).map(l=>l.trim().match(/^([a-fA-F0-9]{64})\s+\*?(?:release\/)?CYIENT-Connect\.apk$/)).filter(m=>m!==null)
 if(matches.length!==1)throw new Error('The published APK checksum could not be verified.')
 return matches[0]![1].toLowerCase()
}
