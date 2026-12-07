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
      // Hidden by the app once the first screen has rendered (src/components/app/native-shell.tsx).
      // No background colour: the images fill the screen and come in light and dark.
      launchAutoHide: false,
      showSpinner: false,
    },
    // The web view ends above the keyboard: on iOS SwiftUI sizes it (ios/App/App/App.swift),
    // on Android Capacitor pads it. The plugin itself does not resize anything.
    Keyboard: {
      resize: "none",
    },
    SystemBars: {
      initialViewportFitValueHint: "cover",
      // Bar icons follow the phone's mode, like the splash; the app sets them per theme
      // once it loads.
      style: "DEFAULT",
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
