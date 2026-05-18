import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { rmSync, readdirSync } from 'fs'
import path from 'path'

// Plugin that removes heavy AI runtime assets after build (they're loaded from CDN at runtime)
function cleanHeavyAssets() {
  return {
    name: 'clean-heavy-assets',
    closeBundle() {
      const outDir = path.resolve('./dist/assets');
      try {
        const files = readdirSync(outDir);
        for (const file of files) {
          if (file.endsWith('.wasm') || file.startsWith('ort.bundle.min') || file.startsWith('ort.webgpu.bundle.min')) {
            rmSync(path.join(outDir, file), { force: true });
            console.log(`  Removed heavy asset: ${file}`);
          }
        }
      } catch {}
    }
  };
}

export default defineConfig({
  plugins: [react(), cleanHeavyAssets()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  }
})
