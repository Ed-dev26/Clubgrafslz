/**
 * Gera as páginas "link vencido" e "link não encontrado" da caixa na nuvem (crm/nuvem/src/pages.ts)
 * com o mesmo visual das páginas do cliente. Rode depois de mudar o visual: npm run nuvem:paginas
 */
import { writeFileSync } from 'node:fs';
import { docs } from '../src/lib/docs.js';

const out = new URL('../../nuvem/src/pages.ts', import.meta.url);
writeFileSync(out, `// Gerado por server/scripts/nuvem-paginas.ts. Não edite à mão.
export const EXPIRED_O = ${JSON.stringify(docs.clientExpiredPage('o'))};
export const EXPIRED_R = ${JSON.stringify(docs.clientExpiredPage('r'))};
export const EXPIRED_C = ${JSON.stringify(docs.clientExpiredPage('c'))};
export const NOT_FOUND = ${JSON.stringify(docs.clientNotFoundPage())};
`);
console.log('Páginas da caixa na nuvem atualizadas.');
