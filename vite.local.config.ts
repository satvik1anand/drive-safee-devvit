import { defineConfig } from 'vite';

// Local development config — serves just the Phaser game without the Devvit plugin.
// Server API calls will fail gracefully (Preloader falls back to default data).
export default defineConfig({
  root: 'src/client',
  publicDir: '../../public',
  server: {
    open: '/game.html',
  },
  resolve: {
    alias: {
      // Allow imports from shared/ to resolve correctly
      '../../shared': '../../shared',
    },
  },
});
