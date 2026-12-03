# Shufflefy - True Random Spotify Shuffler

Shufflefy is a powerful, serverless Spotify playlist shuffler that uses a true randomizer algorithm (Fisher-Yates) to reorder your tracks. Unlike Spotify's built-in shuffle, which often favors certain tracks, Shufflefy ensures every song has an equal chance of being played.

## 🚀 Features

- **True Random Shuffle**: Uses the Fisher-Yates algorithm for unbiased randomization.
- **Serverless Architecture**: Runs entirely in your browser. No backend server required.
- **Secure Authentication**: Uses Spotify's PKCE (Proof Key for Code Exchange) flow for secure, client-side login.
- **Bulk Shuffle**: Select multiple playlists and shuffle them all at once.
- **Progress Tracking**: Real-time feedback as tracks are fetched, shuffled, and updated.
- **Sorting & Filtering**: Easily find and select playlists by name or track count.

## 🛠️ Setup Instructions

To use Shufflefy with your own Spotify account, follow these steps:

### 1. Spotify Developer Setup
1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
2. Create a new App.
3. In the App settings, add your **App URL** to the **Redirect URIs** list.
   - Hosted version: `https://trompedil.github.io/Shufflefy/` (exactly like this, including the trailing slash)
   - *Note: If running locally, use `http://127.0.0.1:3000` and open the app at exactly that address. Spotify no longer accepts `localhost` as a redirect URI.*

### 2. Environment Variables
The `.env` file is **not part of the repository** (it is excluded via `.gitignore`). After cloning, create it manually in the project root and add your Client ID:

```env
VITE_SPOTIFY_CLIENT_ID=your_spotify_client_id
```

- `VITE_SPOTIFY_CLIENT_ID`: Your Spotify App's Client ID (Spotify Developer Dashboard → your app → Settings). With the PKCE flow this ID is not a secret; no Client Secret is needed.
- Restart `npm run dev` after creating or changing `.env` — Vite only reads it on startup.
- `.env.example` can be used as a template.

### 3. Local Development
If you want to run the project locally:
```bash
npm install
npm run dev
```

### 4. Deployment (GitHub Pages)
The app is deployed automatically to **https://trompedil.github.io/Shufflefy/** on every push to `main` by `.github/workflows/deploy.yml`.

- Repository → Settings → Pages → Source: **GitHub Actions**
- Repository → Settings → Secrets and variables → Actions → **Variables**: `VITE_SPOTIFY_CLIENT_ID`
- The production build uses the base path `/Shufflefy/` (`vite.config.ts`); `npm run dev` keeps serving from `/`.
- In Spotify Development Mode, every user except the app owner must be added under **User Management** (max. 5).

## 📱 Mobile Use (APK)

Because Shufflefy is serverless, it is perfectly suited to be bundled as a mobile app using tools like **Capacitor**.

1. Install Capacitor: `npm install @capacitor/core @capacitor/cli`
2. Initialize: `npx cap init`
3. Build the web app: `npm run build`
4. Add Android: `npx cap add android`
5. Open in Android Studio: `npx cap open android`

*Note: You will need to add your custom Android scheme (e.g., `com.shufflefy.app://callback`) to the Spotify Redirect URIs.*

## 🔒 Security & Privacy

- **No Data Collection**: Shufflefy does not store your Spotify data. All processing happens locally in your browser.
- **Secure Tokens**: Authentication tokens are stored in your browser's `localStorage` and never sent to any server other than Spotify's.
- **Open Source**: The code is transparent and runs entirely on the client side.

## 📄 License

MIT
