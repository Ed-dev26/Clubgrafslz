/** Como o cliente conheceu a ClubGraf. Mostra de onde vem a venda (vale investir no Instagram? no app?). */
export const ORIGINS = ['Instagram', 'Indicação de cliente', 'Passou na frente da loja', 'Google', 'WhatsApp', 'App ClubGraf', 'Cardápio web', 'Outro'] as const;
export type Origin = (typeof ORIGINS)[number];
