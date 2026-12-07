import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Applis Android et iOS : le site construit (dist/) est embarqué dans l'appli,
 * le temps réel et les comptes passent par Supabase comme sur le site.
 */
const config: CapacitorConfig = {
  appId: 'io.github.yasinmihci.drawingtogether',
  appName: 'DrawingTogether',
  webDir: 'dist',
  backgroundColor: '#fbf6ee',
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: 'never',
  },
  plugins: {
    // Plein écran bord à bord : les marges du site (env(safe-area-inset-*)) évitent la barre d'état et les gestes
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#ff6b4a',
    },
  },
};

export default config;
