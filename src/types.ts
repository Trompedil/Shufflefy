export interface SpotifyPlaylist {
  id: string;
  name: string;
  images: { url: string }[] | null;
  tracks: { total: number };
  owner: { display_name: string };
}

export interface SpotifyTrack {
  uri: string;
}

export interface ShuffleProgress {
  playlistName: string;
  current: number;
  total: number;
  status: 'fetching' | 'shuffling' | 'updating' | 'done' | 'error';
}
