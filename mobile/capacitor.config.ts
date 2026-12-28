import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.pharmaconnect.app',
  appName: 'MargWhatsapp B2B',
  webDir: 'dist',
  backgroundColor: '#f2f6f1',
  // The design needs Chrome 111 (March 2023) or newer inside the phone. Older phones see update.html, which tells them what to update.
  android: { minWebViewVersion: 111 },
  plugins: { SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover' } },
  // The app's pages load from https://localhost, so that address is in the API's Cors:Origins.
  server: { androidScheme: 'https', hostname: 'localhost', errorPath: 'update.html' },
};

export default config;
