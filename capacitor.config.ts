import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.vivekx01.kharchapaani',
  appName: 'KharchaPaani',
  webDir: 'dist',
  backgroundColor: '#000000',
  loggingBehavior: 'debug',
  plugins: {
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
  },
};

export default config;
