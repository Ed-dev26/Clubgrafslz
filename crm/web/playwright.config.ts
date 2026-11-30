import { defineConfig, devices } from '@playwright/test';

// Testes de ponta a ponta: abrem o CRM num navegador de verdade e clicam como um funcionário.
// Rodam no protótipo (dados falsos), então não precisam de banco de dados.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'e2e-relatorio' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    trace: 'off',
    screenshot: 'only-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Fortaleza',
  },
  projects: [
    { name: 'computador', use: { ...devices['Desktop Edge'], channel: undefined, viewport: { width: 1366, height: 768 } } },
    { name: 'celular', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build:mock && npx vite preview --outDir dist-mock --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
