import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url))

/**
 * Evidence build for E3. It mounts the real v3 components over the product
 * tokens, so the captures measure the same type scale, colors, focus ring, and
 * density as the shipped surface.
 */
export default defineConfig({
  root: here('./'),
  base: './',
  publicDir: here('../../public'),
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      react: here('../../node_modules/react'),
      'react-dom': here('../../node_modules/react-dom'),
    },
  },
  build: {
    outDir: here('./dist'),
    emptyOutDir: true,
  },
})
