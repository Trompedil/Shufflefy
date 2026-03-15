import axios from 'axios';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { SpotifyPlaylist } from '../types';
import * as authService from './spotifyAuth';

const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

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
  const token = await authService.getValidAccessToken();
  if (!token) throw new Error("Session expired. Please log in again.");

  for (const playlist of playlists) {
    onProgress({
      playlistName: playlist.name,
      current: 0,
      total: playlist.tracks.total,
      status: 'fetching'
    });

    const tracks = [];
    let offset = 0;
    
    while (offset < playlist.tracks.total) {
      const currentToken = await authService.getValidAccessToken();
      if (!currentToken) throw new Error("Session expired during export.");

      const res = await axios.get(`${SPOTIFY_API_BASE}/playlists/${playlist.id}/tracks?offset=${offset}&limit=100`, {
        headers: { Authorization: `Bearer ${currentToken}` }
      });

      for (const item of res.data.items) {
        if (!item.track) continue;
        
        const track = item.track;
        tracks.push({
          name: track.name,
          artist: track.artists.map((a: any) => a.name).join(', '),
          album: track.album.name,
          release_date: track.album.release_date,
          isrc: track.external_ids?.isrc || null,
          duration_ms: track.duration_ms,
          track_number: track.track_number,
          disc_number: track.disc_number,
          spotify_uri: track.uri,
          added_at: item.added_at
        });
      }

      offset += 100;
      onProgress({
        playlistName: playlist.name,
        current: Math.min(offset, playlist.tracks.total),
        total: playlist.tracks.total,
        status: 'fetching'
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
