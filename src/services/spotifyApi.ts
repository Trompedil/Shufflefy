import axios, { AxiosRequestConfig } from 'axios';
import { SpotifyPlaylist } from '../types';
import * as authService from './spotifyAuth';

export const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';
export const PAGE_SIZE = 100;

const MAX_ATTEMPTS = 3;
const MAX_RETRY_AFTER_MS = 60_000;

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function isRetryable(err: any): boolean {
  const status = err?.response?.status;
  // No response at all = network error / timeout
  return status === undefined || status === 429 || status >= 500;
}

function retryDelayMs(err: any, attempt: number): number {
  const retryAfter = Number(err?.response?.headers?.['retry-after']);
  if (err?.response?.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(retryAfter * 1000, MAX_RETRY_AFTER_MS);
  }
  return 1000 * 2 ** attempt;
}

/**
 * Performs a Spotify API request with a fresh token and retries on
 * network errors, 429 (honouring Retry-After) and 5xx responses.
 *
 * `beforeRetry` is called before every retry; if it returns true the
 * request is considered done (used to avoid duplicate non-idempotent writes).
 */
export async function spotifyRequest<T = any>(
  config: AxiosRequestConfig,
  beforeRetry?: () => Promise<boolean>
): Promise<T | undefined> {
  for (let attempt = 0; ; attempt++) {
    const token = await authService.getValidAccessToken();
    if (!token) throw new Error('Your session has expired. Please log in again.');

    try {
      const res = await axios.request<T>({
        ...config,
        url: config.url?.startsWith('http') ? config.url : `${SPOTIFY_API_BASE}${config.url}`,
        headers: { ...config.headers, Authorization: `Bearer ${token}` }
      });
      return res.data;
    } catch (err) {
      if (!isRetryable(err) || attempt >= MAX_ATTEMPTS - 1) throw err;
      await sleep(retryDelayMs(err, attempt));
      if (beforeRetry && await beforeRetry()) return undefined;
    }
  }
}

export async function getCurrentUserId(): Promise<string> {
  const me = await spotifyRequest<{ id: string }>({ method: 'GET', url: '/me' });
  return me!.id;
}

export async function getMyPlaylists(): Promise<SpotifyPlaylist[]> {
  const res = await spotifyRequest<{ items: SpotifyPlaylist[] }>({
    method: 'GET',
    url: '/me/playlists?limit=50'
  });
  return res?.items ?? [];
}

/** Current number of entries in a playlist, as reported by Spotify. */
export async function getPlaylistTotal(playlistId: string): Promise<number> {
  const res = await spotifyRequest<{ total: number }>({
    method: 'GET',
    url: `/playlists/${playlistId}/items?limit=1`
  });
  return res?.total ?? 0;
}

export interface PlaylistEntry {
  added_at?: string;
  // Renamed from `track` in the February 2026 Web API changes.
  item: any | null;
}

/**
 * Fetches all entries of a playlist page by page (100 per request).
 * Returns the entries and the total Spotify reported on the first page.
 */
export async function fetchAllPlaylistEntries(
  playlistId: string,
  onPage?: (loaded: number, total: number) => void
): Promise<{ entries: PlaylistEntry[]; total: number }> {
  const entries: PlaylistEntry[] = [];
  let total = 0;
  let offset = 0;

  do {
    const res = await spotifyRequest<{ items: PlaylistEntry[]; total: number }>({
      method: 'GET',
      url: `/playlists/${playlistId}/items?offset=${offset}&limit=${PAGE_SIZE}`
    });
    if (offset === 0) total = res?.total ?? 0;
    const page = res?.items ?? [];
    entries.push(...page);
    offset += PAGE_SIZE;
    onPage?.(Math.min(offset, total), total);
    if (page.length === 0) break;
  } while (offset < total);

  return { entries, total };
}
