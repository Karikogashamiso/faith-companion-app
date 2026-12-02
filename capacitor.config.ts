import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.candlelitwordbible.app",
  appName: "Candlelit Word",
  webDir: "dist/client",
  // Debug Android builds may reach the local Supabase stack over http on 127.0.0.1
  // (android/app/src/debug); release builds never allow plain http.
  server: {
    androidScheme: "https",
  },
  plugins: {
    SplashScreen: {
      // Hidden by the app once the first screen has rendered (src/lib/native-shell.ts).
      launchAutoHide: false,
      backgroundColor: "#171307",
      showSpinner: false,
    },
    // iOS shrinks the web view above the keyboard; on Android Capacitor pads it.
    Keyboard: {
      resize: "native",
    },
    SystemBars: {
      initialViewportFitValueHint: "cover",
    },
    LocalNotifications: {
      smallIcon: "ic_stat_notify",
      iconColor: "#C9A84C",
    },
  },
};

export default config;
