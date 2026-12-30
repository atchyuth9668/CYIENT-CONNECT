// Expo continuous native generation. The private personal pilot is a distinct app.
module.exports = ({config}) => {
  const pilot = process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT === '1';
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || config.extra?.eas?.projectId;
  if (projectId && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(projectId)) throw new Error('Invalid EAS project ID');
  return {
    owner: 'atchyuth-9668',
    ...config,
    name: config.name,
    userInterfaceStyle: 'automatic',
    android: {
      ...config.android,
      ...(pilot ? {package: 'com.cyientconnect.mobile.pilot'} : {}),
      ...(process.env.GOOGLE_SERVICES_JSON ? {googleServicesFile: process.env.GOOGLE_SERVICES_JSON} : {}),
      allowBackup: false,
      blockedPermissions: [
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.RECORD_AUDIO',
        'android.permission.ACCESS_BACKGROUND_LOCATION',
      ],
    },
    extra: {...config.extra, ...(projectId ? {eas: {...config.extra?.eas, projectId}} : {}), personalPilot: pilot},
  };
};
