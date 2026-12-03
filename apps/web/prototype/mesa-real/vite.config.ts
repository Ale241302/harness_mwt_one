import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url))

/**
 * Evidence build for the Mesa fix. It mounts the product's own Mesa page (the
 * same FABERLOOM_SECTIONS entry the app registers), not a second markup, so the
 * captures measure the shipped grid, card and navigation.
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
