// Gera o pacote de documentos (orçamento, recibo, páginas do cliente) para o servidor usar.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  logLevel: 'warn',
  build: {
    lib: { entry: fileURLToPath(new URL('./src/docs/index.ts', import.meta.url)), formats: ['es'], fileName: () => 'docs.mjs' },
    outDir: fileURLToPath(new URL('../server/generated', import.meta.url)),
    emptyOutDir: true,
    minify: false,
    target: 'node22',
  },
});
