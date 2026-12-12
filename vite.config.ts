import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    allowedHosts: [
      '.serveo.net', // Allows any subdomain on serveo.net (e.g., xyz.serveo.net)
      '.serveousercontent.com',// 'your-custom-domain.com', // Or add your exact blocked host string here
    ],
  },
})
