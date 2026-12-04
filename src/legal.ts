// Textos legais: a fonte é legal/textos.json (o cardápio usa os mesmos arquivos).
import textos from '../legal/textos.json';
import empresa from '../legal/empresa.json';

export type DocId = 'privacidade' | 'termos' | 'trocas' | 'empresa';
export type Secao = { t: string; p?: string[]; l?: string[]; p2?: string[] };
export type Doc = { titulo: string; versao: string; atualizado: string; resumo: string; secoes: Secao[] };

export const EMPRESA = empresa as Record<string, string>;
export const DOCS = textos as Record<DocId, Doc>;
export const TERMS_VERSION = DOCS.termos.versao;
export const PRIVACY_VERSION = DOCS.privacidade.versao;

/** Troca {{campo}} pelo dado da empresa. Campo vazio aparece como [a preencher] para nunca publicar dado inventado. */
export const fill = (s: string) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => (EMPRESA[k]?.trim() ? EMPRESA[k] : '[a preencher]'));

export const docTitle = (id: DocId) => DOCS[id].titulo;
