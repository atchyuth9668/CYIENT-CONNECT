import React,{useEffect,useState} from 'react'
import {Avatar,Badge,Brand,FoundationBrand,Button,Card,Empty,Icon,ListRow,Notice,Row,Section,Skeleton,Stack,Text,useDesign} from './ui'
import {VERSION} from './updates'
import {roleName,type Profile,type Route} from './WorkspaceUI'
import {humanError,type AccountDetails} from './roster'

export function RecoveryScreen({open,back}:{open:()=>void;back:()=>void}){
 const {c}=useDesign()
 return <Stack gap={22} style={{flexGrow:1,justifyContent:'center',paddingVertical:30}}><Brand size={56}/><Icon name="lock-reset" size={36}/><Text variant="hero">Reset password</Text><Text color={c.muted}>Use your work email on the secure recovery page. Follow the reset link sent to your email, then return to the app to sign in.</Text><Button label="Open password recovery" icon="open-in-new" onPress={open}/><Button label="Back to sign in" secondary icon="arrow-left" onPress={back}/><FoundationBrand/></Stack>
}
export function ProfileScreen({profile,email,load,navigate,signOut}:{profile:Profile;email:string;load:()=>Promise<AccountDetails>;navigate:(r:Route)=>void;signOut:()=>void}){
 const {c}=useDesign(),[details,setDetails]=useState<AccountDetails|null>(null),[error,setError]=useState(''),[revision,reload]=useState(0)
 useEffect(()=>{let live=true;setError('');setDetails(null);load().then(d=>{if(live)setDetails(d)}).catch(e=>{if(live)setError(humanError(e))});return()=>{live=false}},[profile.id,revision])
 const field=(label:string,value:string)=><Stack gap={3} style={{borderBottomColor:c.border,borderBottomWidth:1,paddingBottom:12}}><Text variant="small" color={c.muted}>{label}</Text><Text weight="600">{value}</Text></Stack>
 return <Stack gap={16}><Card><Row style={{alignItems:'center',gap:15}}><Avatar size={68} name={details?.full_name||profile.name}/><Stack style={{flex:1}} gap={6}><Text variant="h2">{details?.full_name||profile.name}</Text><Badge tone="primary" label={roleName[profile.role]}/></Stack></Row><Button label="Log out" icon="logout" variant="secondary" onPress={signOut}/></Card><Section title="Personal information"/><Card>{field('Email address',details?.email||email||'Not available')}{details?<>{field('Phone number',details.phone||'Not provided')}{field('School access',details.school?.name||(profile.role==='admin'||profile.role==='service_provider'?'All schools':profile.role==='trainer'?'Not assigned':'Assigned coverage'))}</>:error?<><Notice message={error} tone="danger"/><Button label="Retry" secondary onPress={()=>reload(n=>n+1)}/></>:<Skeleton/>}</Card><Section title="Account settings"/><Card padding={0}><ListRow icon="lock-reset" title="Change password" onPress={()=>navigate('Security')}/><ListRow icon="theme-light-dark" title="Appearance" onPress={()=>navigate('Settings')}/><ListRow icon="update" title="App updates" onPress={()=>navigate('Updates')} last/></Card><FoundationBrand/><Text variant="micro" color={c.muted} style={{textAlign:'center'}}>Version {VERSION}</Text></Stack>
}
