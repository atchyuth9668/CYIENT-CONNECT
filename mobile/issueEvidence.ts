import * as Crypto from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'
import {File,Paths} from 'expo-file-system'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX=5*1024*1024
function identity(user:string,id:string){if(!uuid.test(user)||!uuid.test(id))throw new Error('Invalid attachment identity.');return 'cyient.issue.'+user+'.'+id}
function locations(user:string,id:string){const key=identity(user,id);return {key,file:new File(Paths.document,key+'.sealed'),aad:Uint8Array.from(key,c=>c.charCodeAt(0))}}
export async function sealEvidence(user:string,id:string,uri:string){
 const {key,file,aad}=locations(user,id),original=new File(uri)
 if(original.size<=0||original.size>MAX)throw new Error('Attachment must be 5 MB or smaller.')
 const encryption=await Crypto.AESEncryptionKey.generate(Crypto.AESKeySize.AES256)
 const sealed=await Crypto.aesEncryptAsync(await original.arrayBuffer(),encryption,{additionalData:aad})
 try{await SecureStore.setItemAsync(key,await encryption.encoded('base64'));file.create({overwrite:false});file.write(await sealed.combined());return file.uri}catch(e){await SecureStore.deleteItemAsync(key).catch(()=>{});if(file.exists)file.delete();throw e}
}
export async function openEvidence(user:string,id:string){
 const {key,file,aad}=locations(user,id),secret=await SecureStore.getItemAsync(key)
 if(!secret||!file.exists||file.size>MAX+64)throw new Error('Encrypted attachment unavailable. Keep the draft and reattach the original file.')
 const encryption=await Crypto.AESEncryptionKey.import(secret,'base64'),sealed=Crypto.AESSealedData.fromCombined(await file.arrayBuffer())
 const bytes=await Crypto.aesDecryptAsync(sealed,encryption,{additionalData:aad})
 if(bytes.byteLength<=0||bytes.byteLength>MAX)throw new Error('Invalid attachment.')
 return bytes
}
export async function removeEvidence(user:string,id:string){
 const {key,file}=locations(user,id)
 await SecureStore.deleteItemAsync(key);if(file.exists)file.delete()
}
