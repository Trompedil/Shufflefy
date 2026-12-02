import { SpotifyPlaylist, ShuffleProgress } from '../types';
import {
  PAGE_SIZE,
  spotifyRequest,
  getPlaylistTotal,
  fetchAllPlaylistEntries
} from './spotifyApi';

const PENDING_KEY = 'shufflefy_pending';

/**
 * Recovery record for a shuffle that is being written back to Spotify.
 * It is stored before the first write and removed only after the result
 * was verified, so an interrupted shuffle can be resumed later.
 */
export interface PendingShuffle {
  playlistId: string;
  name: string;
  uris: string[];
  nextIndex: number;
}

export type ShuffleResult =
  | { status: 'done'; removedUnavailable: number }
  | { status: 'skipped'; reason: string };

type ProgressFn = (progress: ShuffleProgress) => void;

export function getPendingShuffle(): PendingShuffle | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function savePendingShuffle(pending: PendingShuffle) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
}

export function clearPendingShuffle() {
  localStorage.removeItem(PENDING_KEY);
}

function fisherYates<T>(array: T[]): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/** Writes one batch: PUT (replace) for the first, POST (append) for the rest. */
async function writeBatch(pending: PendingShuffle, index: number) {
  const batch = pending.uris.slice(index, index + PAGE_SIZE);
  if (index === 0) {
    // PUT replaces the whole playlist, so retrying it is safe.
    await spotifyRequest({
      method: 'PUT',
      url: `/playlists/${pending.playlistId}/items`,
      data: { uris: batch }
    });
  } else {
    // POST appends; before a retry check whether the failed attempt
    // actually went through, to avoid adding the batch twice.
    await spotifyRequest(
      {
        method: 'POST',
        url: `/playlists/${pending.playlistId}/items`,
        data: { uris: batch }
      },
      async () => (await getPlaylistTotal(pending.playlistId)) === index + batch.length
    );
  }
  return batch.length;
}

async function writeAndVerify(pending: PendingShuffle, onProgress: ProgressFn) {
  const total = pending.uris.length;
  onProgress({ playlistName: pending.name, current: pending.nextIndex, total, status: 'updating' });

  while (pending.nextIndex < total) {
    pending.nextIndex += await writeBatch(pending, pending.nextIndex);
    savePendingShuffle(pending);
    onProgress({ playlistName: pending.name, current: pending.nextIndex, total, status: 'updating' });
  }

  onProgress({ playlistName: pending.name, current: total, total, status: 'verifying' });
  const actual = await getPlaylistTotal(pending.playlistId);
  if (actual !== total) {
    // Keep the record but restart from scratch on resume: the PUT rewrites the full list.
    pending.nextIndex = 0;
    savePendingShuffle(pending);
    throw new Error(
      `"${pending.name}" has ${actual} tracks after shuffling, expected ${total}. ` +
      `Use "Resume" to rewrite the playlist from the saved copy.`
    );
  }

  clearPendingShuffle();
}

export async function shufflePlaylist(
  playlist: SpotifyPlaylist,
  onProgress: ProgressFn
): Promise<ShuffleResult> {
  onProgress({ playlistName: playlist.name, current: 0, total: playlist.items?.total ?? 0, status: 'fetching' });

  // 1. Fetch all entries (read-only, nothing is changed yet)
  const { entries, total } = await fetchAllPlaylistEntries(playlist.id, (loaded, t) =>
    onProgress({ playlistName: playlist.name, current: loaded, total: t, status: 'fetching' })
  );

  // 2. Safety checks before the first write
  if (entries.length !== total) {
    return { status: 'skipped', reason: `"${playlist.name}" changed while loading. Please try again.` };
  }
  const uris: string[] = entries.map(e => e.item?.uri).filter((uri): uri is string => !!uri);
  if (uris.some(uri => uri.startsWith('spotify:local:'))) {
    return {
      status: 'skipped',
      reason: `"${playlist.name}" contains local files, which Spotify does not allow to be re-added. Skipped.`
    };
  }
  if (uris.length === 0) {
    return { status: 'skipped', reason: `"${playlist.name}" has no playable tracks. Skipped.` };
  }

  // 3. Shuffle locally
  onProgress({ playlistName: playlist.name, current: 0, total: uris.length, status: 'shuffling' });
  fisherYates(uris);

  // 4. Store the recovery record, then write back and verify
  const pending: PendingShuffle = { playlistId: playlist.id, name: playlist.name, uris, nextIndex: 0 };
  savePendingShuffle(pending);
  await writeAndVerify(pending, onProgress);

  return { status: 'done', removedUnavailable: entries.length - uris.length };
}

/** Continues an interrupted shuffle from the saved recovery record. */
export async function resumePendingShuffle(onProgress: ProgressFn): Promise<void> {
  const pending = getPendingShuffle();
  if (!pending) return;

  // The last batch may have been written without the record being updated
  // (e.g. the tab was closed right after the request). Align with Spotify's
  // actual state; if it doesn't match a known point, rewrite from scratch.
  const actual = await getPlaylistTotal(pending.playlistId);
  const nextBatchEnd = Math.min(pending.nextIndex + PAGE_SIZE, pending.uris.length);
  if (pending.nextIndex > 0 && actual === nextBatchEnd) {
    pending.nextIndex = nextBatchEnd;
  } else if (actual !== pending.nextIndex) {
    pending.nextIndex = 0;
  }
  savePendingShuffle(pending);

  await writeAndVerify(pending, onProgress);
}
