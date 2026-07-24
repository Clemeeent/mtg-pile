import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset URLs, so the same build works served from a domain root
  // (Netlify/Vercel) or a subpath (GitHub Pages project site).
  base: './',
  plugins: [react(), tailwindcss()],
})
