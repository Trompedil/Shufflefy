import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { SpotifyPlaylist, getTrackCount } from '../types';
import { fetchAllPlaylistEntries } from './spotifyApi';

export interface ExportProgress {
  playlistName: string;
  current: number;
  total: number;
  status: 'fetching' | 'zipping' | 'downloading';
}

export async function exportPlaylists(
  playlists: SpotifyPlaylist[],
  onProgress: (progress: ExportProgress) => void
) {
  const zip = new JSZip();

  for (const playlist of playlists) {
    onProgress({
      playlistName: playlist.name,
      current: 0,
      total: getTrackCount(playlist),
      status: 'fetching'
    });

    const { entries } = await fetchAllPlaylistEntries(playlist.id, (loaded, total) =>
      onProgress({ playlistName: playlist.name, current: loaded, total, status: 'fetching' })
    );

    const tracks = [];
    for (const entry of entries) {
      // `item` (formerly `track`) is null for deleted/unavailable entries
      const track = entry.item;
      if (!track) continue;

      tracks.push({
        name: track.name,
        artist: track.artists?.map((a: any) => a.name).join(', ') ?? null,
        album: track.album?.name ?? null,
        release_date: track.album?.release_date ?? null,
        isrc: track.external_ids?.isrc || null,
        duration_ms: track.duration_ms,
        track_number: track.track_number,
        disc_number: track.disc_number,
        spotify_uri: track.uri,
        added_at: entry.added_at
      });
    }

    // Add JSON file to zip
    const fileName = `${playlist.name.replace(/[/\\?%*:|"<>]/g, '-')}.json`;
    zip.file(fileName, JSON.stringify(tracks, null, 2));
  }

  onProgress({
    playlistName: 'Finalizing',
    current: playlists.length,
    total: playlists.length,
    status: 'zipping'
  });

  const content = await zip.generateAsync({ type: 'blob' });

  onProgress({
    playlistName: 'Downloading',
    current: playlists.length,
    total: playlists.length,
    status: 'downloading'
  });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  saveAs(content, `spotify-export-${timestamp}.zip`);
}
