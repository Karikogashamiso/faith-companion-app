/**
 * The app's own URL scheme, registered by the iOS and Android projects. Email links
 * and OAuth return to `candlelitword://app/...` until universal / app links exist.
 */
export const APP_URL_SCHEME = "candlelitword";

/** The Android package and iOS bundle id (`appId` in capacitor.config.ts). */
export const APP_ID = "com.candlelitwordbible.app";

/** `VITE_AUTH_RETURN_BASE` of the native build (`vite build --mode native`). */
export const NATIVE_AUTH_RETURN_BASE = `${APP_URL_SCHEME}://app`;

/** The Vite mode of the build that goes into the iOS and Android apps. */
export const NATIVE_BUILD_MODE = "native";
