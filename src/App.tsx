import React, { useState, useEffect, useCallback } from 'react';
import { 
  Music, 
  Shuffle, 
  LogOut, 
  Menu, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Loader2,
  ChevronRight,
  Play,
  Check,
  Square,
  CheckSquare,
  ArrowUpDown,
  SortAsc,
  SortDesc,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SpotifyPlaylist, ShuffleProgress, getTrackCount } from './types';
import * as authService from './services/spotifyAuth';
import * as exportService from './services/exportService';
import * as spotifyApi from './services/spotifyApi';
import * as shuffleService from './services/shuffleService';

function describeError(err: any, fallback: string): string {
  return err?.response?.data?.error?.message || err?.message || fallback;
}

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [playlists, setPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [selectedPlaylists, setSelectedPlaylists] = useState<Set<string>>(new Set());
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [shuffleProgress, setShuffleProgress] = useState<ShuffleProgress | null>(null);
  const [exportProgress, setExportProgress] = useState<exportService.ExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [hiddenPlaylistCount, setHiddenPlaylistCount] = useState(0);
  const [pendingShuffle, setPendingShuffle] = useState<shuffleService.PendingShuffle | null>(
    () => shuffleService.getPendingShuffle()
  );
  const [sortBy, setSortBy] = useState<'name' | 'count'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const sortedPlaylists = [...playlists].sort((a, b) => {
    const modifier = sortOrder === 'asc' ? 1 : -1;
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name) * modifier;
    } else {
      return (getTrackCount(a) - getTrackCount(b)) * modifier;
    }
  });

  const resetMessages = () => {
    setError(null);
    setSuccessMessage(null);
    setNotices([]);
  };

  const checkAuth = useCallback(async () => {
    // Check for code in URL (callback)
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const errorParam = params.get("error");

    if (errorParam) {
      console.error("Spotify Auth Error:", errorParam);
      if (window.opener) {
        window.opener.postMessage({ type: 'SPOTIFY_AUTH_ERROR', error: errorParam }, window.location.origin);
        window.close();
      } else {
        setError(`Spotify error: ${errorParam}`);
      }
      return;
    }

    if (code) {
      console.log("Auth code detected in URL:", code);
      // If we are in a popup, send the code to the opener and close
      if (window.opener) {
        console.log("Sending code to opener...");
        window.opener.postMessage({ type: 'SPOTIFY_AUTH_CODE', code }, window.location.origin);
        // Small delay to ensure message is sent before closing
        setTimeout(() => window.close(), 100);
        return;
      }

      try {
        setIsLoading(true);
        console.log("Exchanging code for token...");
        await authService.getAccessToken(code);
        console.log("Token exchange successful!");
        // Clean up URL
        window.history.replaceState({}, document.title, window.location.pathname);
        setIsAuthenticated(true);
        setError(null);
      } catch (err: any) {
        console.error("Auth exchange error:", err);
        setError(`Login failed: ${err.message || "Unknown error"}. Please try again.`);
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const token = await authService.getValidAccessToken();
    setIsAuthenticated(!!token);
  }, []);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      console.log("Received message from origin:", event.origin);
      
      // Security check: only accept messages from our own origin
      // We use a more flexible check to handle potential trailing slashes or minor variations
      const currentOrigin = window.location.origin.replace(/\/$/, '');
      const eventOrigin = event.origin.replace(/\/$/, '');
      
      if (eventOrigin !== currentOrigin) {
        console.warn("Origin mismatch:", eventOrigin, "vs", currentOrigin);
        return;
      }

      if (event.data?.type === 'SPOTIFY_AUTH_CODE') {
        const { code } = event.data;
        console.log("Received auth code from popup");
        try {
          setIsLoading(true);
          await authService.getAccessToken(code);
          setIsAuthenticated(true);
          resetMessages();
        } catch (err) {
          console.error("Auth error from popup", err);
          setError("Failed to complete authentication from popup.");
        } finally {
          setIsLoading(false);
        }
      } else if (event.data?.type === 'SPOTIFY_AUTH_ERROR') {
        console.error("Received auth error from popup:", event.data.error);
        setError(`Spotify authentication failed: ${event.data.error}`);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchPlaylists();
    }
  }, [isAuthenticated]);

  const fetchPlaylists = async () => {
    setIsLoading(true);
    try {
      const [userId, all] = await Promise.all([
        spotifyApi.getCurrentUserId(),
        spotifyApi.getMyPlaylists()
      ]);
      // Since February 2026 Spotify only returns playlist contents for
      // playlists the user owns or collaborates on; hide the rest.
      const editable = all.filter(p => p && (p.owner?.id === userId || p.collaborative));
      setPlaylists(editable);
      setHiddenPlaylistCount(all.length - editable.length);
    } catch (err) {
      console.error('Failed to fetch playlists', err);
      setError('Failed to load playlists. Please try logging in again.');
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async () => {
    try {
      // Use direct redirect for PWA (standalone) or mobile devices to avoid popup issues
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      
      await authService.redirectToAuthCodeFlow(isStandalone || isMobile);
    } catch (err) {
      setError('Could not initiate login. Please try again.');
    }
  };

  const handleLogout = async () => {
    authService.clearTokens();
    setIsAuthenticated(false);
    setPlaylists([]);
    setSelectedPlaylists(new Set());
    setIsMenuOpen(false);
  };

  const handleExport = async () => {
    if (selectedPlaylists.size === 0) {
      setError("Please select at least one playlist to export.");
      return;
    }

    setIsLoading(true);
    resetMessages();
    setIsMenuOpen(false);

    try {
      const selected = playlists.filter(p => selectedPlaylists.has(p.id));
      await exportService.exportPlaylists(selected, (progress) => {
        setExportProgress(progress);
      });
      setSuccessMessage(`Export complete! ${selected.length} playlist${selected.length === 1 ? '' : 's'} saved.`);
    } catch (err: any) {
      console.error('Export error', err);
      setError(describeError(err, 'An error occurred during export.'));
    } finally {
      setIsLoading(false);
      setExportProgress(null);
    }
  };

  const togglePlaylist = (id: string) => {
    const next = new Set(selectedPlaylists);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedPlaylists(next);
  };

  const selectAll = () => {
    setSelectedPlaylists(new Set(playlists.map(p => p.id)));
  };

  const deselectAll = () => {
    setSelectedPlaylists(new Set());
  };

  const handleShuffleError = (err: any, fallback: string) => {
    console.error('Shuffle error', err);
    // A recovery record may have been written; show the resume banner.
    setPendingShuffle(shuffleService.getPendingShuffle());
    if (err?.response?.status === 401) {
      setError('Spotify session expired. Please log in again. An interrupted shuffle can be resumed afterwards.');
      setIsAuthenticated(false);
    } else {
      setError(describeError(err, fallback));
    }
  };

  const shufflePlaylists = async () => {
    if (shuffleService.getPendingShuffle()) {
      setError('Please resume or discard the interrupted shuffle first.');
      return;
    }

    setIsLoading(true);
    resetMessages();

    const skipped: string[] = [];
    let shuffledCount = 0;
    let removedUnavailable = 0;

    try {
      for (const playlistId of Array.from(selectedPlaylists)) {
        const playlist = playlists.find(p => p.id === playlistId);
        if (!playlist) continue;

        const result = await shuffleService.shufflePlaylist(playlist, setShuffleProgress);
        if (result.status === 'skipped') {
          skipped.push(result.reason);
        } else {
          shuffledCount++;
          removedUnavailable += result.removedUnavailable;
        }
      }

      if (shuffledCount > 0) {
        setSuccessMessage(`${shuffledCount} playlist${shuffledCount === 1 ? '' : 's'} shuffled successfully!`);
      }
      if (removedUnavailable > 0) {
        skipped.push(`${removedUnavailable} unavailable track${removedUnavailable === 1 ? ' was' : 's were'} removed.`);
      }
    } catch (err: any) {
      handleShuffleError(err, 'An error occurred during shuffling.');
    } finally {
      setNotices(skipped);
      setIsLoading(false);
      setShuffleProgress(null);
    }
  };

  const resumeShuffle = async () => {
    setIsLoading(true);
    resetMessages();
    try {
      await shuffleService.resumePendingShuffle(setShuffleProgress);
      setPendingShuffle(null);
      setSuccessMessage('Interrupted shuffle completed!');
    } catch (err: any) {
      handleShuffleError(err, 'Could not resume the shuffle.');
    } finally {
      setIsLoading(false);
      setShuffleProgress(null);
    }
  };

  const discardPendingShuffle = () => {
    shuffleService.clearPendingShuffle();
    setPendingShuffle(null);
  };

  if (isAuthenticated === null) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="w-10 h-10 text-spotify-green animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto bg-spotify-black shadow-2xl relative overflow-hidden">
      {/* Header */}
      <header className="p-6 flex items-center justify-between z-20">
        <div className="flex items-center gap-2">
          <div className="bg-spotify-green p-1.5 rounded-full">
            <Shuffle className="w-5 h-5 text-black" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Shufflefy</h1>
        </div>
        
        {isAuthenticated && (
          <button 
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="p-2 hover:bg-spotify-light rounded-full transition-colors"
          >
            {isMenuOpen ? <X /> : <Menu />}
          </button>
        )}
      </header>

      {/* Burger Menu Overlay */}
      <AnimatePresence>
        {isMenuOpen && (
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute inset-0 bg-spotify-dark z-30 p-8 flex flex-col"
          >
            <div className="flex justify-end mb-8">
              <button onClick={() => setIsMenuOpen(false)} className="p-2 hover:bg-spotify-light rounded-full">
                <X className="w-8 h-8" />
              </button>
            </div>
            <nav className="flex flex-col gap-6">
              <button 
                onClick={handleExport}
                disabled={selectedPlaylists.size === 0 || isLoading}
                className={`flex items-center gap-4 text-2xl font-semibold transition-colors ${
                  selectedPlaylists.size > 0 && !isLoading 
                    ? 'text-white hover:text-spotify-green' 
                    : 'text-gray-600 cursor-not-allowed'
                }`}
              >
                <Download className="w-8 h-8" />
                Export ({selectedPlaylists.size})
              </button>
              <button 
                onClick={handleLogout}
                className="flex items-center gap-4 text-2xl font-semibold text-red-500 hover:text-red-400 transition-colors"
              >
                <LogOut className="w-8 h-8" />
                Logout
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1 flex flex-col p-6 overflow-hidden">
        {!isAuthenticated ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-8">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-24 h-24 bg-spotify-green rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(29,185,84,0.3)]"
            >
              <Music className="w-12 h-12 text-black" />
            </motion.div>
            <div>
              <h2 className="text-3xl font-bold mb-3">Better Shuffling.</h2>
              <p className="text-gray-400 max-w-[280px]">
                Connect your Spotify account to experience true random playlist shuffling.
              </p>
            </div>
            
            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-4 rounded-xl flex items-center gap-3 text-sm">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                {error}
              </div>
            )}

            <button
              onClick={handleLogin}
              className="w-full bg-spotify-green text-black font-bold py-4 rounded-full hover:scale-105 active:scale-95 transition-all shadow-lg flex items-center justify-center gap-2"
            >
              Connect Spotify
            </button>
            <p className="text-xs text-gray-500 uppercase tracking-widest font-semibold">
              Secure OAuth Connection
            </p>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            {pendingShuffle && !isLoading && (
              <div className="bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 p-4 rounded-xl mb-4 space-y-3">
                <div className="flex items-start gap-3 text-sm">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <span>
                    The shuffle of <strong>{pendingShuffle.name}</strong> was interrupted
                    ({pendingShuffle.nextIndex} / {pendingShuffle.uris.length} tracks written).
                    A complete copy is saved on this device.
                  </span>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={resumeShuffle}
                    className="flex-1 bg-yellow-400 text-black font-bold py-2 rounded-full text-sm"
                  >
                    Resume
                  </button>
                  <button
                    onClick={discardPendingShuffle}
                    className="flex-1 border border-yellow-400/40 font-bold py-2 rounded-full text-sm"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between mb-2">
              <h2 className="text-2xl font-bold">Your Playlists</h2>
              <div className="flex gap-3">
                <button onClick={selectAll} className="text-xs font-bold text-spotify-green uppercase tracking-wider">Select All</button>
                <button onClick={deselectAll} className="text-xs font-bold text-gray-400 uppercase tracking-wider">Clear</button>
              </div>
            </div>

            <div className="flex items-center gap-4 mb-6 text-xs font-bold text-gray-400 uppercase tracking-widest">
              <div className="flex items-center gap-2">
                <span>Sort by:</span>
                <button 
                  onClick={() => setSortBy(sortBy === 'name' ? 'count' : 'name')}
                  className={`px-2 py-1 rounded transition-colors ${sortBy === 'name' ? 'text-spotify-green bg-spotify-green/10' : 'hover:text-white'}`}
                >
                  Name
                </button>
                <button 
                  onClick={() => setSortBy(sortBy === 'count' ? 'name' : 'count')}
                  className={`px-2 py-1 rounded transition-colors ${sortBy === 'count' ? 'text-spotify-green bg-spotify-green/10' : 'hover:text-white'}`}
                >
                  Tracks
                </button>
              </div>
              <button 
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                className="ml-auto flex items-center gap-1 hover:text-white transition-colors"
              >
                {sortOrder === 'asc' ? <SortAsc className="w-4 h-4" /> : <SortDesc className="w-4 h-4" />}
                {sortOrder === 'asc' ? 'Asc' : 'Desc'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar -mx-2 px-2 space-y-3">
              {sortedPlaylists.map((playlist) => (
                <motion.div
                  key={playlist.id}
                  onClick={() => togglePlaylist(playlist.id)}
                  className={`p-3 rounded-xl flex items-center gap-4 cursor-pointer transition-all border ${
                    selectedPlaylists.has(playlist.id) 
                      ? 'bg-spotify-light border-spotify-green/30' 
                      : 'bg-transparent border-transparent hover:bg-spotify-light/50'
                  }`}
                >
                  <div className="relative w-14 h-14 flex-shrink-0">
                    <img 
                      src={playlist.images?.[0]?.url || 'https://picsum.photos/seed/music/200/200'} 
                      alt={playlist.name}
                      className="w-full h-full object-cover rounded-md shadow-md"
                      referrerPolicy="no-referrer"
                    />
                    {selectedPlaylists.has(playlist.id) && (
                      <div className="absolute -top-1 -right-1 bg-spotify-green rounded-full p-0.5 shadow-lg">
                        <Check className="w-3 h-3 text-black font-bold" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold truncate">{playlist.name}</h3>
                    <p className="text-sm text-gray-400 truncate">{getTrackCount(playlist)} tracks</p>
                  </div>
                  <div className="text-spotify-green">
                    {selectedPlaylists.has(playlist.id) ? <CheckSquare className="w-6 h-6" /> : <Square className="w-6 h-6 text-gray-600" />}
                  </div>
                </motion.div>
              ))}
              {hiddenPlaylistCount > 0 && (
                <p className="text-xs text-gray-500 text-center pt-2 pb-1">
                  {hiddenPlaylistCount} followed playlist{hiddenPlaylistCount === 1 ? ' is' : 's are'} hidden.
                  Spotify only allows access to playlists you own or collaborate on.
                </p>
              )}
            </div>

            <div className="pt-6 space-y-4">
              {shuffleProgress && (
                <div className="bg-spotify-light p-4 rounded-2xl space-y-3">
                  <div className="flex justify-between text-sm font-medium">
                    <span className="truncate max-w-[200px]">{shuffleProgress.playlistName}</span>
                    <span className="text-spotify-green capitalize">{shuffleProgress.status}...</span>
                  </div>
                  <div className="h-2 bg-spotify-black rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-spotify-green"
                      initial={{ width: 0 }}
                      animate={{ width: `${shuffleProgress.total ? (shuffleProgress.current / shuffleProgress.total) * 100 : 0}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-tighter text-center">
                    {shuffleProgress.current} / {shuffleProgress.total} tracks processed
                  </p>
                </div>
              )}

              {exportProgress && (
                <div className="bg-spotify-light p-4 rounded-2xl space-y-3">
                  <div className="flex justify-between text-sm font-medium">
                    <span className="truncate max-w-[200px]">{exportProgress.playlistName}</span>
                    <span className="text-blue-400 capitalize">{exportProgress.status}...</span>
                  </div>
                  <div className="h-2 bg-spotify-black rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-blue-400"
                      initial={{ width: 0 }}
                      animate={{ width: `${exportProgress.total ? (exportProgress.current / exportProgress.total) * 100 : 0}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-tighter text-center">
                    {exportProgress.current} / {exportProgress.total} tracks exported
                  </p>
                </div>
              )}

              {successMessage && (
                <motion.div
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="bg-spotify-green/10 border border-spotify-green/20 text-spotify-green p-4 rounded-xl flex items-center gap-3"
                >
                  <CheckCircle2 className="w-6 h-6" />
                  <span className="font-bold">{successMessage}</span>
                </motion.div>
              )}

              {notices.length > 0 && (
                <div className="bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 p-4 rounded-xl flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <ul className="text-sm space-y-1">
                    {notices.map((notice, i) => <li key={i}>{notice}</li>)}
                  </ul>
                </div>
              )}

              {error && (
                <motion.div 
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="bg-red-500/10 border border-red-500/20 text-red-500 p-4 rounded-xl flex items-center gap-3"
                >
                  <AlertCircle className="w-6 h-6" />
                  <span className="text-sm font-medium">{error}</span>
                </motion.div>
              )}

              <button
                disabled={selectedPlaylists.size === 0 || isLoading || !!pendingShuffle}
                onClick={shufflePlaylists}
                className={`w-full py-4 rounded-full font-bold text-lg transition-all flex items-center justify-center gap-3 shadow-xl ${
                  selectedPlaylists.size > 0 && !isLoading && !pendingShuffle
                    ? 'bg-spotify-green text-black hover:scale-105 active:scale-95'
                    : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                }`}
              >
                {isLoading ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <>
                    <Shuffle className="w-6 h-6" />
                    Shuffle {selectedPlaylists.size} Playlists
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Background Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-64 bg-spotify-green/10 blur-[120px] -z-10 pointer-events-none" />
    </div>
  );
}
