import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({command, mode, isPreview}) => {
  const env = loadEnv(mode, '.', '');
  return {
    // GitHub Pages serves the app from https://trompedil.github.io/Shufflefy/
    base: command === 'build' || isPreview ? '/Shufflefy/' : '/',
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_SPOTIFY_REDIRECT_URI': JSON.stringify(env.VITE_SPOTIFY_REDIRECT_URI || env.SPOTIFY_REDIRECT_URI),
      'import.meta.env.VITE_SPOTIFY_CLIENT_ID': JSON.stringify(env.VITE_SPOTIFY_CLIENT_ID || env.SPOTIFY_CLIENT_ID),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
