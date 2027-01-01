import {serverFailureMessage} from './recoveryDiagnostics'
import {File,Paths} from 'expo-file-system'
import {StorageAccessFramework,EncodingType} from 'expo-file-system/legacy'
import {Platform} from 'react-native'
export type ReportInput={month:string;schoolId:string;trainerIds:string[];format:'xlsx'|'pdf'}
export async function saveReport(apiUrl:string,token:string,input:ReportInput){
 if(Platform.OS!=='android')throw new Error('File export is currently available on Android. Use the website on other devices.')
 const mime=input.format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/pdf'
 const name='CYIENT-attendance-'+input.month+'.'+input.format
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),90000)
 let bytes:ArrayBuffer
 try{
  const response=await fetch(apiUrl+'/admin/attendance-report',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(input),signal:ctrl.signal})
  if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(response.status>=500?serverFailureMessage(response.status,response.headers.get('x-request-id'),'Could not download attendance. Try again.'):data.error||'Could not download attendance. Try again.')}
  if(!response.headers.get('content-type')?.includes(mime))throw new Error('The server did not return a report.')
  bytes=await response.arrayBuffer()
 }finally{clearTimeout(timeout)}
 const choice=await StorageAccessFramework.requestDirectoryPermissionsAsync()
 if(!choice.granted)return false
 const cache=new File(Paths.cache,name+'-'+Date.now())
 let output:string|undefined
 try{
  cache.create();cache.write(new Uint8Array(bytes))
  output=await StorageAccessFramework.createFileAsync(choice.directoryUri,name.slice(0,-input.format.length-1),mime)
  await StorageAccessFramework.writeAsStringAsync(output,await cache.base64(),{encoding:EncodingType.Base64})
  return true
 }catch(e){if(output)await StorageAccessFramework.deleteAsync(output).catch(()=>{});throw e}
 finally{if(cache.exists)cache.delete()}
}
