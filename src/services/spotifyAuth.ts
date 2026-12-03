/**
 * Spotify PKCE Authentication Service
 */

const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID;

// Origin plus the Vite base path: https://trompedil.github.io/Shufflefy/ on GitHub Pages,
// http://127.0.0.1:3000 locally (no trailing slash, must match the Spotify Dashboard exactly)
const REDIRECT_URI = import.meta.env.BASE_URL === '/'
  ? window.location.origin
  : window.location.origin + import.meta.env.BASE_URL;

const SCOPE = [
  "playlist-read-private",
  "playlist-read-collaborative",
  "playlist-modify-public",
  "playlist-modify-private"
].join(" ");

export interface SpotifyTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  expires_at: number;
}

/**
 * Generates a random string for the code verifier
 */
function generateRandomString(length: number) {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < length; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

/**
 * Generates a code challenge from the code verifier
 */
async function generateCodeChallenge(codeVerifier: string) {
  const data = new TextEncoder().encode(codeVerifier);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode.apply(null, [...new Uint8Array(digest)]))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Generates the Spotify authorization URL
 */
export async function getAuthUrl() {
  const verifier = generateRandomString(128);
  const challenge = await generateCodeChallenge(verifier);

  localStorage.setItem("verifier", verifier);

  const params = new URLSearchParams();
  params.append("client_id", CLIENT_ID);
  params.append("response_type", "code");
  params.append("redirect_uri", REDIRECT_URI);
  params.append("scope", SCOPE);
  params.append("code_challenge_method", "S256");
  params.append("code_challenge", challenge);

  return `https://accounts.spotify.com/authorize?${params.toString()}`;
}

/**
 * Initiates the Spotify login flow
 * @param useRedirect If true, uses window.location.assign instead of a popup
 */
export async function redirectToAuthCodeFlow(useRedirect = false) {
  if (!CLIENT_ID) {
    throw new Error("Spotify Client ID is missing. Please set VITE_SPOTIFY_CLIENT_ID in the app settings.");
  }
  const url = await getAuthUrl();
  
  if (useRedirect) {
    window.location.assign(url);
    return;
  }

  const width = 600;
  const height = 700;
  const left = window.screen.width / 2 - width / 2;
  const top = window.screen.height / 2 - height / 2;

  const authWindow = window.open(
    url,
    "spotify_auth",
    `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,status=yes`
  );

  if (!authWindow) {
    throw new Error("Popup blocked. Please allow popups for this site.");
  }
}

/**
 * Exchanges the auth code for access tokens
 */
export async function getAccessToken(code: string): Promise<SpotifyTokens> {
  const verifier = localStorage.getItem("verifier");

  const params = new URLSearchParams();
  params.append("client_id", CLIENT_ID);
  params.append("grant_type", "authorization_code");
  params.append("code", code);
  params.append("redirect_uri", REDIRECT_URI);
  params.append("code_verifier", verifier!);

  const result = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  });

  if (!result.ok) {
    const errorData = await result.json();
    console.error("Spotify token exchange failed:", errorData);
    throw new Error(errorData.error_description || "Failed to get access token");
  }

  const tokens = await result.json();
  
  const spotifyTokens: SpotifyTokens = {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_in: tokens.expires_in,
    expires_at: Date.now() + (tokens.expires_in * 1000)
  };

  saveTokens(spotifyTokens);
  return spotifyTokens;
}

/**
 * Refreshes the access token using the refresh token
 */
export async function refreshAccessToken(refreshToken: string): Promise<SpotifyTokens> {
  const params = new URLSearchParams();
  params.append("client_id", CLIENT_ID);
  params.append("grant_type", "refresh_token");
  params.append("refresh_token", refreshToken);

  const result = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params
  });

  if (!result.ok) {
    const errorData = await result.json();
    console.error("Spotify token refresh failed:", errorData);
    throw new Error(errorData.error_description || "Failed to refresh token");
  }

  const tokens = await result.json();
  const currentTokens = getStoredTokens();
  
  const spotifyTokens: SpotifyTokens = {
    access_token: tokens.access_token,
    // Spotify might not return a new refresh token, so keep the old one if so
    refresh_token: tokens.refresh_token || currentTokens?.refresh_token || refreshToken,
    expires_in: tokens.expires_in,
    expires_at: Date.now() + (tokens.expires_in * 1000)
  };

  saveTokens(spotifyTokens);
  return spotifyTokens;
}

/**
 * Saves tokens to local storage
 */
export function saveTokens(tokens: SpotifyTokens) {
  localStorage.setItem("spotify_tokens", JSON.stringify(tokens));
}

/**
 * Retrieves tokens from local storage
 */
export function getStoredTokens(): SpotifyTokens | null {
  const tokens = localStorage.getItem("spotify_tokens");
  return tokens ? JSON.parse(tokens) : null;
}

/**
 * Clears tokens from local storage
 */
export function clearTokens() {
  localStorage.removeItem("spotify_tokens");
  localStorage.removeItem("verifier");
}

/**
 * Gets a valid access token, refreshing it if necessary
 */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = getStoredTokens();
  if (!tokens) {
    console.log("No stored tokens found");
    return null;
  }

  const now = Date.now();
  const buffer = 60000; // 1 minute
  const isExpired = now > tokens.expires_at - buffer;

  if (isExpired) {
    console.log("Token expired or expiring soon, refreshing...", {
      now,
      expires_at: tokens.expires_at,
      diff: tokens.expires_at - now
    });
    try {
      const refreshed = await refreshAccessToken(tokens.refresh_token);
      return refreshed.access_token;
    } catch (err) {
      console.error("Failed to refresh token", err);
      clearTokens();
      return null;
    }
  }

  return tokens.access_token;
}
