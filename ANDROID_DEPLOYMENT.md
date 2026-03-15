# Android Deployment Guide (APK)

This guide explains how to turn your Shufflefy web application into an Android APK. Since Shufflefy is already a high-quality PWA, you have two main options.

---

## Prerequisites

1. **Node.js & npm**: Installed on your local machine.
2. **Android Studio**: Installed and configured with the Android SDK.
3. **Spotify Developer Dashboard**: You will need to add new Redirect URIs for your mobile app.

---

## Option 1: Capacitor (Recommended)
Capacitor is the modern successor to Cordova. It turns your web app into a native container.

### 1. Install Capacitor
In your project root, run:
```bash
npm install @capacitor/core @capacitor/cli
npx cap init
```
*   **App Name**: Shufflefy
*   **App ID**: com.shufflefy.app (or your choice)

### 2. Add Android Platform
```bash
npm install @capacitor/android
npx cap add android
```

### 3. Build and Sync
Every time you make a change to your web code, you must build and sync:
```bash
npm run build
npx cap copy
npx cap sync
```

### 4. Open in Android Studio
```bash
npx cap open android
```
In Android Studio, click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

---

## Option 2: Bubblewrap (TWA)
If you want the easiest path that exactly mirrors your PWA, use **Bubblewrap**. It creates a "Trusted Web Activity".

1. Install the CLI: `npm install -g @bubblewrap/cli`
2. Initialize: `bubblewrap init --manifest=https://your-app-url.run.app/manifest.json`
3. Build: `bubblewrap build`

This will generate a signed APK ready for your phone or the Play Store.

---

## ⚠️ Crucial: Spotify Configuration

Native apps handle redirects differently than browsers. To make login work in your APK:

### 1. Register a Custom Scheme
In your `capacitor.config.json` (if using Option 1), add:
```json
{
  "appId": "com.shufflefy.app",
  "appName": "Shufflefy",
  "webDir": "dist",
  "server": {
    "androidScheme": "https",
    "hostname": "shufflefy.app"
  }
}
```

### 2. Update Spotify Dashboard
You must add your mobile redirect URI to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard):
*   **For Capacitor**: `https://shufflefy.app` (or whatever hostname you set)
*   **For Bubblewrap**: Use your existing web URL (e.g., `https://ais-pre-...run.app`)

### 3. Handle the "Verifier"
The PKCE "code_verifier" is stored in `sessionStorage`. On some Android WebViews, `sessionStorage` can be cleared when the app switches to the browser. 
*   **Tip**: If login fails on the APK, you may need to modify `spotifyAuth.ts` to use `localStorage` instead of `sessionStorage` for the `code_verifier`.

---

## Troubleshooting

*   **Cleartext Traffic**: If your app doesn't load, ensure your `AndroidManifest.xml` allows traffic to your domain or uses `https`.
*   **Keytool**: For Bubblewrap, you will need to generate a signing key. Bubblewrap will guide you through this during the `init` process.
*   **Redirect Loop**: If the app opens the browser but doesn't return to the app, check your **Intent Filters** in `AndroidManifest.xml`.
