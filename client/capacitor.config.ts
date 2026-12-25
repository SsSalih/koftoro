import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.koftoro.app',
  appName: 'Koftoro',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_koftoro',
      iconColor: '#14c38e',
      sound: 'default',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0f1114',
      overlaysWebView: false,
    },
  },
};

export default config;
