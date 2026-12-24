// Expo continuous native generation. The private personal pilot is a distinct app.
module.exports = ({config}) => {
  const pilot = process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT === '1';
  return {
    ...config,
    name: pilot ? 'CYIENT Connect Pilot' : config.name,
    userInterfaceStyle: 'automatic',
    android: {
      ...config.android,
      ...(pilot ? {package: 'com.cyientconnect.mobile.pilot'} : {}),
      allowBackup: false,
      blockedPermissions: [
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.RECORD_AUDIO',
        'android.permission.ACCESS_BACKGROUND_LOCATION',
      ],
    },
    extra: {...config.extra, personalPilot: pilot},
  };
};
