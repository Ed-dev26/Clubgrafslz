/**
 * Avisos de envio na fila. No CRM instalado, "na fila" pode ser falta de configuração (caixa na nuvem ou
 * Gmail ainda não ligados) e não falta de internet: o aviso diz o motivo certo.
 */
export interface SendSetup { link: boolean; email: boolean }

export function queueBanner(internet: boolean, setup?: SendSetup): string | null {
  if (setup && !setup.link) return 'O envio por link ainda não foi ligado (falta configurar a caixa na nuvem, Parte 4 da instalação). Dá para imprimir; os envios ficam na fila e saem sozinhos depois.';
  if (!internet) return 'Internet fora do ar. Dá para imprimir; os envios ficam na fila.';
  return null;
}

export function queuedMessage(channel: 'whatsapp' | 'email', setup?: SendSetup): string {
  if (setup && channel === 'email' && !setup.email) return 'O envio ficou na fila: o e-mail da gráfica (Gmail) ainda não foi configurado no CRM (Parte 4 da instalação). Ele sai sozinho quando estiver configurado.';
  if (setup && !setup.link) return 'O envio ficou na fila: o envio por link ainda não foi configurado (Parte 4 da instalação). Ele sai sozinho quando estiver configurado.';
  return 'Sem internet agora. O envio ficou na fila e o CRM tenta de novo sozinho quando a internet voltar.';
}
