import {captureWorkspaceRecovery} from './productionMonitoring'
import React,{useEffect,useState} from 'react'
import {Platform, ScrollView} from 'react-native'
import {SafeAreaView} from 'react-native-safe-area-context'
import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'
import {Brand,Button,Card,Stack,Text,useDesign} from './ui'
import {createRecoveryEvent,parseRecoveryEvent,RECOVERY_KEY} from './recoveryDiagnostics'

function RecoveryScreen({reference,retry}:{reference:string|null;retry:()=>void}){
 const {c}=useDesign()
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}>
   <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',padding:24}}>
     <Card style={{width:'100%',maxWidth:440,alignSelf:'center'}}>
       <Stack gap={16}>
         <Brand size={52}/>
         <Text variant="title" accessibilityRole="header">Unable to display this screen</Text>
         <Text color={c.muted}>Try reopening the workspace. Saved records and queued submissions will not be deleted.</Text>
         {reference&&<Stack gap={3}><Text variant="small" color={c.muted}>Support reference</Text><Text selectable variant="small" weight="600">{reference}</Text></Stack>}
         <Button label="Reopen workspace" onPress={retry}/>
       </Stack>
     </Card>
   </ScrollView>
 </SafeAreaView>
}

// A render error is contained to the workspace; persistent auth, encrypted
// drafts and outboxes are never cleared here. Native process crashes and
// rejected event-handler promises are outside React boundary coverage.
export class RecoveryBoundary extends React.Component<React.PropsWithChildren,{failed:boolean;reference:string|null}>{
 state={failed:false,reference:null as string|null}
 static getDerivedStateFromError(){return {failed:true,reference:null}}
 componentDidCatch(){
  captureWorkspaceRecovery()
  try{
   const event=createRecoveryEvent(Crypto.randomUUID(),new Date().toISOString())
   if(!event)return
   this.setState({reference:event.reference})
   if(Platform.OS!=='web')void SecureStore.setItemAsync(RECOVERY_KEY,JSON.stringify(event)).catch(()=>{})
  }catch{/* Recovery UI must remain usable even if diagnostics storage fails. */}
 }
 render(){
  return this.state.failed?<RecoveryScreen reference={this.state.reference} retry={()=>this.setState({failed:false,reference:null})}/>:this.props.children
 }
}

// Only render a support record when a recovery actually occurred on this device.
export function RecoveryHistory(){
 const {c}=useDesign()
 const [event,setEvent]=useState<ReturnType<typeof parseRecoveryEvent>>(null)
 useEffect(()=>{
  let active=true
  if(Platform.OS!=='web')void SecureStore.getItemAsync(RECOVERY_KEY).then(raw=>{if(active)setEvent(parseRecoveryEvent(raw))}).catch(()=>{})
  return()=>{active=false}
 },[])
 if(!event)return null
 return <Card><Text weight="600">Last workspace recovery</Text>
   <Text color={c.muted} variant="small">{new Date(event.occurredAt).toLocaleString()}</Text>
   <Text selectable variant="small">{event.reference}</Text>
 </Card>
}
