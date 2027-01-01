import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.hakkacl.openhakka',
  appName: 'OpenHakka',
  webDir: 'dist',
  backgroundColor: '#FAF7F2',
  plugins: {
    SystemBars: {
      style: 'DEFAULT',
      insetsHandling: 'native',
    },
  },
};

export default config;
