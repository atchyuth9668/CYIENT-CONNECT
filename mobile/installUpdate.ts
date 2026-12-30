import {Platform} from 'react-native'
import * as FS from 'expo-file-system/legacy'
import {File} from 'expo-file-system'
import * as IntentLauncher from 'expo-intent-launcher'
import {sha256} from '@noble/hashes/sha2.js'
import {bytesToHex} from '@noble/hashes/utils.js'
import {parseReleaseChecksum,updateDownloadURLs,newerVersion,VERSION,retryTransfer,type UpdateRelease} from './updates'
export type InstallProgress={stage:'checksum'|'downloading'|'verifying'|'installer';percent:number|null}

async function publishedChecksum(url:string,uri:string){
 // Android's native file transfer avoids the short JS fetch timeout and handles redirects.
 try{
  await retryTransfer(async()=>{
   await FS.deleteAsync(uri,{idempotent:true})
   const result=await FS.downloadAsync(url,uri,{cache:false})
   if(result.status!==200)throw new Error('Release checksum unavailable.')
  })
  const info=await FS.getInfoAsync(uri)
  if(!info.exists||info.size<64||info.size>4096)throw new Error('Invalid release checksum.')
  return parseReleaseChecksum(await FS.readAsStringAsync(uri))
 }catch{throw new Error('Unable to verify release information. Check your connection or use the official browser download.')}
 finally{await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{})}
}
async function hashFile(uri:string,progress:(percent:number)=>void){
 const file=new File(uri),size=file.size
 if(!size||size<1024||size>500*1024*1024)throw new Error('Invalid update file size.')
 const hash=sha256.create(),handle=file.open()
 try{let offset=0;while(offset<size){const bytes=await handle.readBytes(Math.min(1024*1024,size-offset));if(!bytes.length)throw new Error('The update file is incomplete.');hash.update(bytes);offset+=bytes.length;progress(offset/size*100)}return bytesToHex(hash.digest())}
 finally{handle.close()}
}
let installing=false
export async function cleanupInstalledUpdates(){
 if(Platform.OS!=='android'||!FS.cacheDirectory)return
 try{for(const name of await FS.readDirectoryAsync(FS.cacheDirectory)){const version=/^cyient-connect-update-(\d{1,3}\.\d{1,3}\.\d{1,3})\.apk$/.exec(name)?.[1];if(version&&!newerVersion(version,VERSION))await FS.deleteAsync(FS.cacheDirectory+name,{idempotent:true})}}catch{/* cache cleanup never blocks startup */}
}
export async function installUpdate(release:UpdateRelease,onProgress:(x:InstallProgress)=>void){
 if(Platform.OS!=='android'||!FS.cacheDirectory)throw new Error('In-app APK updates are available on Android only.')
 const urls=updateDownloadURLs(release),uri=FS.cacheDirectory+'cyient-connect-update-'+release.version+'.apk'
 if(installing)throw new Error('An update is already in progress.')
 installing=true
 try{
  onProgress({stage:'checksum',percent:null})
  const expected=await publishedChecksum(urls.checksum,uri+'.sha256')
  try{
   await retryTransfer(async()=>{
    await FS.deleteAsync(uri,{idempotent:true})
    onProgress({stage:'downloading',percent:0})
    const download=FS.createDownloadResumable(urls.apk,uri,{cache:false},({totalBytesWritten,totalBytesExpectedToWrite})=>onProgress({stage:'downloading',percent:totalBytesExpectedToWrite>0?Math.min(100,totalBytesWritten/totalBytesExpectedToWrite*100):null}))
    const result=await download.downloadAsync()
    if(!result||result.status!==200)throw new Error('Incomplete download.')
   },2)
  }catch{throw new Error('The update download did not complete. Try again on Wi-Fi or use the official browser download.')}
  onProgress({stage:'verifying',percent:0})
  const actual=await hashFile(uri,percent=>onProgress({stage:'verifying',percent}))
  if(actual!==expected)throw new Error('Update integrity check failed. The file was discarded.')
  const contentUri=await FS.getContentUriAsync(uri)
  onProgress({stage:'installer',percent:100})
  // Android verifies the installed package and certificate; user must approve the update.
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW',{data:contentUri,type:'application/vnd.android.package-archive',flags:1})
 }catch(e){await FS.deleteAsync(uri,{idempotent:true}).catch(()=>{});throw e}finally{installing=false}
}
