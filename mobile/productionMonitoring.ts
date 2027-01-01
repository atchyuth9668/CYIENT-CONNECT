import * as Application from 'expo-application'
import * as Sentry from '@sentry/react-native'
import {Platform} from 'react-native'
import approval from './monitoring-release.json'
import {productionMonitoringDsn} from './monitoringPolicy'
import {safeMonitoringEvent} from './monitoringPrivacy'
let active=false
// Initialization is gated and must not break the workspace even on SDK errors.
export function startProductionMonitoring(){
 if(active||Platform.OS!=='android')return
 const dsn=productionMonitoringDsn(approval,process.env.EXPO_PUBLIC_CYIENT_SENTRY_PRODUCTION,process.env.EXPO_PUBLIC_SENTRY_PRODUCTION_DSN,{package:Application.applicationId,version:Application.nativeApplicationVersion,build:Application.nativeBuildVersion})
 if(!dsn)return
 const release=Application.applicationId+'@'+Application.nativeApplicationVersion+'+'+Application.nativeBuildVersion
 try{
  Sentry.init({
   dsn,enabled:true,release,dist:Application.nativeBuildVersion!,environment:'production',
   enableNative:true,enableNativeCrashHandling:true,sendDefaultPii:false,
   attachScreenshot:false,attachViewHierarchy:false,enableAutoSessionTracking:false,
   enableAutoBreadcrumbTracking:false,enableNetworkBreadcrumbs:false,enableCaptureFailedRequests:false,
   enableAutoPerformanceTracing:false,enableAppStartTracking:false,enableNativeFramesTracking:false,
   enableWatchdogTerminationTracking:false,enableAppHangTracking:false,enableLogs:false,maxBreadcrumbs:0,
   tracesSampleRate:0,profilesSampleRate:0,replaysSessionSampleRate:0,replaysOnErrorSampleRate:0,
   // Deliberately opt out of automatic JS integrations; the workspace boundary
   // reports only a constant error. Native fatal payloads need server-side review.
   defaultIntegrations:false,
   beforeSend:event=>{
    const safe=safeMonitoringEvent(event)
    return safe&&safe.environment==='production'&&safe.release===release?{...safe,type:undefined}:null
   },
  })
  active=true
 }catch{/* Crash monitoring failure must never prevent sign-in. */}
}
export function captureWorkspaceRecovery(){
 if(!active)return
 // No original exception, stack, route, user or record identifier is passed.
 try{Sentry.captureException(new Error('Application error'))}catch{/* Best effort only. */}
}
