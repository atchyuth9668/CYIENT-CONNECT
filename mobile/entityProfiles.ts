import type {SupabaseClient} from '@supabase/supabase-js'
import * as ImagePicker from 'expo-image-picker'
import {File,Paths} from 'expo-file-system'
export type EntityKind='trainer'|'school'|'student'
export type EntityTarget={kind:EntityKind;id:string}
type Entity={id:string;name:string;active:boolean;archived:boolean;created_at:string;email?:string|null;phone?:string|null;address?:string|null;date_of_birth?:string|null;joining_date?:string|null;first_assignment?:string|null;school_name?:string|null;school_id?:string|null;has_login?:boolean;code?:string;city?:string|null;maps_url?:string|null;class_name?:string|null;roll_number?:string|null}
type Assignment={id:string;name:string;related_id:string;started_on:string;ended_on:string|null;start_source:string;end_reason:string|null;current:boolean}
type Session={id:string;session_date:string;school_name:string;class_name:string;trainer_name:string;topic:string;duration_minutes:number;present_count:number;late_count:number;absent_count:number;student_status:string|null}
export type EntityProfile={entity:Entity;metrics:Record<string,number|null>;assignments:Assignment[];classes:{id:string;name:string;active:boolean;students:number}[];assessments:{id:string;assessed_on:string;skill:string;score:number;remarks:string;class_name:string}[];class_history:{id:string;academic_year:number;from_class_name:string;to_class_name:string}[];sessions:Session[];page:number;page_size:number;photo?:string|null}
export interface EntitySource{load:(target:EntityTarget,page:number)=>Promise<EntityProfile>;setJoining:(id:string,date:string|null)=>Promise<void>}
const bucket='staff-profile-photos'
const path=(id:string)=>id+'/avatar'
export async function profilePhoto(db:SupabaseClient,id:string):Promise<string|null>{
 const {data,error}=await db.storage.from(bucket).createSignedUrl(path(id),300)
 return error?null:data?.signedUrl||null
}
export async function chooseProfilePhoto(db:SupabaseClient,id:string,source:'camera'|'gallery'='gallery'){
 let uri:string|undefined
 if(source==='camera'){
  const permission=await ImagePicker.requestCameraPermissionsAsync()
  if(!permission.granted)throw new Error(permission.canAskAgain?'Camera permission is required to take your profile photo.':'Allow camera access in Android Settings → Apps → CYIENT Connect → Permissions.')
  const result=await ImagePicker.launchCameraAsync({mediaTypes:['images'],cameraType:ImagePicker.CameraType.front,allowsEditing:true,aspect:[1,1],quality:0.7})
  if(result.canceled)return false
  uri=result.assets[0]?.uri
 }else{
  const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.7})
  if(result.canceled)return false
  uri=result.assets[0]?.uri
 }
 if(!uri)return false
 const file=new File(uri)
 try{
  if(!file.size||file.size>5242880)throw new Error('Choose a JPG, PNG or WebP image up to 5 MB.')
  const bytes=await file.arrayBuffer(),b=new Uint8Array(bytes)
  const mime=b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71?'image/png':b[0]===82&&b[1]===73&&b[2]===70&&b[3]===70&&b[8]===87&&b[9]===69&&b[10]===66&&b[11]===80?'image/webp':null
  if(!mime)throw new Error('Choose a supported JPG, PNG or WebP image.')
  const {error}=await db.storage.from(bucket).upload(path(id),bytes,{contentType:mime,upsert:true,cacheControl:'0'})
  if(error)throw new Error('Photo could not be uploaded. Please retry.')
  return true
 }finally{try{if(uri.startsWith(Paths.cache.uri)&&file.exists)file.delete()}catch{/* cache cleanup is best effort */}}
}
export async function removeProfilePhoto(db:SupabaseClient,id:string){const {error}=await db.storage.from(bucket).remove([path(id)]);if(error)throw new Error('Photo could not be removed. Please retry.');return true}
export function createEntitySource(db:SupabaseClient):EntitySource{return {
 async load(target,page){
  const {data,error}=await db.rpc('entity_profile',{entity_kind:target.kind,target_id:target.id,session_page:page})
  if(error||!data?.entity)throw new Error('Profile could not be loaded. Check your access and connection.')
  return {...data,photo:target.kind==='trainer'?await profilePhoto(db,target.id):null} as EntityProfile
 },
 async setJoining(id,date){const {error}=await db.rpc('set_trainer_joining_date',{target_id:id,joined_on:date});if(error)throw new Error('Joining date could not be saved. Check the date and try again.')}
}}
