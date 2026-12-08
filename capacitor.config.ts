import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.axel.balance',
  appName: 'Balance',
  webDir: 'dist',
  server: {
    url: 'https://streaks-and-second-winds.lovable.app/',
    cleartext: false,
  },
  plugins: {
    Browser: {
      // Navegador in-app para OAuth en Android
    },
  },
};

export default config;