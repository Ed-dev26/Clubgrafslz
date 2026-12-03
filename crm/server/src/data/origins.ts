/** Cópia de web/src/lib/origins.ts (o teste unit confere que as duas são iguais; o banco também só aceita estas). */
export const ORIGINS = ['Instagram', 'Indicação de cliente', 'Passou na frente da loja', 'Google', 'WhatsApp', 'App ClubGraf', 'Cardápio web', 'Outro'] as const;
export type Origin = (typeof ORIGINS)[number];
