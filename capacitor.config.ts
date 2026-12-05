import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.khelaghor.app",
  appName: "Khelaghor",
  // This app is server-rendered by Next.js, not exported as a static bundle.
  // Keep `public` as the local fallback asset directory and load the live app URL.
  webDir: "public",
  server: {
    url: process.env.CAPACITOR_SERVER_URL || "https://khelaghor-zeta.vercel.app",
    cleartext: false,
    androidScheme: "https",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: "#0a0a0a",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0a0a0a",
    },
  },
};

export default config;
