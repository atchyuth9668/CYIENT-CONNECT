// Dedicated synthetic Android smoke entry. Never imported by the production App.
import React,{useState} from 'react'
import {registerRootComponent} from 'expo'
import {Button,View,Text,StyleSheet} from 'react-native'
import * as Sentry from '@sentry/react-native'
import {safeMonitoringEvent} from './monitoringPrivacy'
const dsn=process.env.EXPO_PUBLIC_SENTRY_PRODUCTION_DSN||''
const release='com.cyientconnect.mobile.monitoring@2.9.2+14'
const enabled=process.env.EXPO_PUBLIC_CYIENT_SENTRY_TEST==='1'
  && /^https:\/\/[a-z0-9]{32}@o4512701684383744\.ingest\.us\.sentry\.io\/4512701844619264$/.test(dsn)
if(enabled){
 Sentry.init({
  dsn,enabled:true,release,dist:'14',environment:'staging',enableNative:true,enableNativeCrashHandling:true,
  sendDefaultPii:false,attachScreenshot:false,attachViewHierarchy:false,enableAutoSessionTracking:false,
  enableAutoBreadcrumbTracking:false,enableNetworkBreadcrumbs:false,enableCaptureFailedRequests:false,
  enableAutoPerformanceTracing:false,enableAppStartTracking:false,enableNativeFramesTracking:false,
  enableWatchdogTerminationTracking:false,enableAppHangTracking:false,enableLogs:false,maxBreadcrumbs:0,
  tracesSampleRate:0,profilesSampleRate:0,replaysSessionSampleRate:0,replaysOnErrorSampleRate:0,
  defaultIntegrations:false,
  beforeSend:event=>{const safe=safeMonitoringEvent(event);return safe?{...safe,type:undefined}:null},
 })
}
function Harness(){
 const [status,setStatus]=useState('Ready — synthetic tests only')
 return <View style={styles.screen}>
  <Text style={styles.title}>CYIENT Monitoring QA</Text>
  <Text style={styles.body}>{enabled?'Synthetic telemetry only. No school or account data.':'Configuration unavailable'}</Text>
  <Text accessibilityLiveRegion="polite" style={styles.body}>{status}</Text>
  <Button title="Send synthetic JS error" disabled={!enabled} onPress={async()=>{
   setStatus('Sending synthetic error')
   const id=Sentry.captureException(new Error('Synthetic production-project QA error'))
   const flushed=await Sentry.flush()
   setStatus(flushed?'Synthetic JS flushed '+id:'Synthetic flush failed')
  }}/>
  <Button title="Trigger synthetic native crash" disabled={!enabled} onPress={()=>Sentry.nativeCrash()}/>
  <Button title="Flush recovered events" disabled={!enabled} onPress={async()=>{
   setStatus(await Sentry.flush()?'Recovered queue flushed':'Recovered queue flush failed')
  }}/>
 </View>
}
const styles=StyleSheet.create({screen:{flex:1,justifyContent:'center',padding:24,gap:16,backgroundColor:'#eff8f6'},title:{fontSize:24,fontWeight:'700',color:'#064e49'},body:{fontSize:16,color:'#172b2b'}})
registerRootComponent(Harness)
