export interface SpotifyPlaylist {
  id: string;
  name: string;
  images: { url: string }[] | null;
  // Since the February 2026 Web API changes, `tracks` was renamed to `items`.
  // `items` is only present for playlists the user owns or collaborates on.
  items?: { total: number } | null;
  owner: { id: string; display_name?: string };
  collaborative: boolean;
}

export interface SpotifyTrack {
  uri: string;
}

export interface ShuffleProgress {
  playlistName: string;
  current: number;
  total: number;
  status: 'fetching' | 'shuffling' | 'updating' | 'verifying' | 'done' | 'error';
}

export function getTrackCount(playlist: SpotifyPlaylist): number {
  return playlist.items?.total ?? 0;
}
