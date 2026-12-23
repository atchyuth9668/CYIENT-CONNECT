import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'

// Explicitly saved drafts are encrypted by the platform keystore. A small
// manifest atomically selects chunks; no staff data is cached in AsyncStorage.
type Manifest={version:string;chunks:number}
const key=(user:string)=>'cyient.draft.'+user
const readManifest=async(user:string):Promise<Manifest|null>=>{
 const value=await SecureStore.getItemAsync(key(user))
 return value?JSON.parse(value):null
}
const cleanup=async(user:string,m:Manifest|null)=>{
 if(m)for(let i=0;i<m.chunks;i++)await SecureStore.deleteItemAsync(key(user)+'.'+m.version+'.'+i).catch(()=>{})
}
export async function saveDraft(user:string,draft:unknown){
 const value=JSON.stringify(draft),version=Crypto.randomUUID(),chunks=value.match(/[\s\S]{1,450}/g)||[]
 if(chunks.length>2500)throw new Error('Draft is too large for this device.')
 const old=await readManifest(user),next={version,chunks:chunks.length}
 try{for(let i=0;i<chunks.length;i++)await SecureStore.setItemAsync(key(user)+'.'+version+'.'+i,chunks[i])
  await SecureStore.setItemAsync(key(user),JSON.stringify(next))
 }catch(e){await cleanup(user,next);throw e}
 await cleanup(user,old)
}
export async function readDraft<T>(user:string):Promise<T|null>{
 const m=await readManifest(user);if(!m)return null
 const chunks:string[]=[]
 for(let i=0;i<m.chunks;i++){const value=await SecureStore.getItemAsync(key(user)+'.'+m.version+'.'+i);if(value===null)throw new Error('Draft is incomplete.');chunks.push(value)}
 return JSON.parse(chunks.join('')) as T
}
export async function clearDraft(user:string){
 const m=await readManifest(user);await SecureStore.deleteItemAsync(key(user));await cleanup(user,m)
}
