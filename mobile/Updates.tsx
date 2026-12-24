import React,{useEffect,useState} from 'react'
import {Linking,Platform} from 'react-native'
import {Button,Card,Icon,Notice,Row,Stack,Text,useDesign} from './ui'
import {checkUpdate,VERSION,type UpdateRelease} from './updates'
export function UpdateScreen({available,check,checking,error,checked}:{available:UpdateRelease|null;check:()=>void;checking:boolean;error:string;checked:boolean}){
 const {c}=useDesign(),[openError,setOpenError]=useState('')
 return <Stack gap={16}><Card><Row><Icon name="update" size={32}/><Stack style={{flex:1}} gap={4}><Text variant="h2">CYIENT Connect</Text><Text color={c.muted}>Installed version {VERSION}</Text></Stack></Row>{(error||openError)&&<Notice message={error||openError} tone="warning"/>}{available?<><Text variant="h2">Version {available.version} is available</Text>{available.notes&&<Text color={c.muted}>{available.notes}</Text>}<Button label="Download update" icon="download" onPress={()=>void Linking.openURL(available.url).catch(()=>setOpenError('Unable to open the download. Please try again.'))}/><Text variant="small" color={c.muted}>Open the downloaded APK and confirm the Android installation. Save any unfinished work first.</Text></>:checked&&!error?<Notice tone="success" message="No newer published version is available."/>:null}<Button label="Check for updates" icon="refresh" secondary loading={checking} onPress={check}/></Card></Stack>
}
