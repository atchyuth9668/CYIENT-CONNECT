// Expo continuous native generation. The private personal pilot is a distinct app.
module.exports = ({config}) => {
  const pilot = process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT === '1';
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || config.extra?.eas?.projectId;
  if (projectId && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(projectId)) throw new Error('Invalid EAS project ID');
  const androidPackage = pilot ? 'com.cyientconnect.mobile.pilot' : config.android?.package;
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  if (googleServicesFile) {
    const fs = require('node:fs');
    let firebase;
    try { firebase = JSON.parse(fs.readFileSync(googleServicesFile, 'utf8')); }
    catch { throw new Error('Google services configuration is missing or malformed'); }
    const androidClient = firebase.client?.find(client => client.client_info?.android_client_info?.package_name === androidPackage);
    if (!androidClient) {
      throw new Error('Google services configuration does not match the Android package');
    }
    if (pilot && (firebase.project_info?.project_id !== 'cyient-connect' ||
        String(firebase.project_info?.project_number) !== '893845951395' ||
        androidClient.client_info?.mobilesdk_app_id !== '1:893845951395:android:784b3f75f05a4c03470016' ||
        !androidClient.api_key?.some(key => typeof key.current_key === 'string' && key.current_key.length > 0))) {
      throw new Error('Google services configuration does not match the approved CYIENT Connect Firebase project');
    }
  }
  const pilotOTA = pilot && process.env.EXPO_PUBLIC_CYIENT_EAS_UPDATES === '1';
  if (pilotOTA && !projectId) throw new Error('Expo project ID is required for pilot updates');
  if (pilotOTA) {
    const backend = require('./android-pilot.config.json');
    if (process.env.EXPO_PUBLIC_SUPABASE_URL !== backend.supabaseUrl ||
        process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY !== backend.publishableKey ||
        process.env.EXPO_PUBLIC_API_URL !== backend.apiUrl) {
      throw new Error('Pilot OTA must target the approved live pilot backend. Check the public build environment.');
    }
  }
  return {
    owner: 'atchyuth-9668',
    ...config,
    name: config.name,
    userInterfaceStyle: 'automatic',
    android: {
      ...config.android,
      ...(pilot ? {package: 'com.cyientconnect.mobile.pilot'} : {}),
      ...(googleServicesFile ? {googleServicesFile} : {}),
      allowBackup: false,
      blockedPermissions: [
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.RECORD_AUDIO',
        'android.permission.ACCESS_BACKGROUND_LOCATION',
      ],
    },
    // Only an explicitly opted-in signed pilot build can use the OTA test channel.
    // Change the app version whenever native dependencies or configuration change.
    ...(pilotOTA ? {
      runtimeVersion: 'cyient-pilot-' + config.version,
      updates: { enabled: true, url: 'https://u.expo.dev/' + projectId, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0, requestHeaders: { 'expo-channel-name': 'pilot-qa' } },
    } : { updates: { enabled: false } }),
    extra: {...config.extra, ...(projectId ? {eas: {...config.extra?.eas, projectId}} : {}), personalPilot: pilot},
  };
};
