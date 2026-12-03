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
    // The web view ends above the keyboard: on iOS SwiftUI sizes it (ios/App/App/App.swift),
    // on Android Capacitor pads it. The plugin itself does not resize anything.
    Keyboard: {
      resize: "none",
    },
    SystemBars: {
      initialViewportFitValueHint: "cover",
      // Light bar icons from the start: the splash and most themes are dark.
      style: "DARK",
    },
    // Only the providers the apps offer go into the native builds (the plugin's sync hook
    // leaves the others' SDKs out). Apple is used on iOS only; Android has no Apple button.
    SocialLogin: {
      providers: { google: true, apple: true, facebook: false, twitter: false },
      logLevel: 1,
    },
    LocalNotifications: {
      smallIcon: "ic_stat_notify",
      iconColor: "#C9A84C",
    },
  },
};

export default config;
