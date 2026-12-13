import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Tests never use the real .env: these addresses don't exist, so a test can't reach your project.
export default defineConfig({
  plugins: [react()],
  envDir: './tests',
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost:5173/' } },
    include: ['tests/**/*.test.{js,jsx}'],
    setupFiles: './tests/setup.js',
    env: { VITE_SUPABASE_URL: 'https://test.invalid', VITE_SUPABASE_ANON_KEY: 'test-key', VITE_API_URL: 'http://backend.invalid' },
  },
})
