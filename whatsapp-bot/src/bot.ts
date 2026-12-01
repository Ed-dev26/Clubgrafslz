import { STORE, products, productLine, isOpenNow } from './catalog.ts';
import { askClaude, resetHistory } from './ai.ts';
import { sendText } from './whatsapp.ts';
import type { IncomingMessage } from './whatsapp.ts';

// Conversas entregues a um humano: o bot fica calado até expirar ou o cliente digitar "menu".
const handoffs = new Map<string, number>();
const HANDOFF_MS = Number(process.env.HANDOFF_HOURS ?? 4) * 3600_000;
const greeted = new Map<string, number>();

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();

function menu(name?: string): string {
  const hi = name ? `Olá, ${name.split(' ')[0]}!` : 'Olá!';
  const aberto = isOpenNow() ? '' : `\n_Agora estamos fora do horário (${STORE.hoursText}), mas respondemos assim que abrirmos._\n`;
  return `${hi} Eu sou o assistente da *${STORE.name}* 👋${aberto}
Responda com um número:

*1* – Produtos e preços
*2* – Horário e endereço
*3* – Fazer orçamento ou pedido
*4* – Falar com um atendente

Ou é só escrever sua dúvida que eu respondo.`;
}

function productList(): string {
  return `*Nossos produtos* (a partir de):\n${products.map((p) => `• ${p.name} — ${p.options[0][1].toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`).join('\n')}\n\nQuer detalhes, prazos ou quantidades de algum? É só dizer o nome.`;
}

async function handoff(from: string, name: string | undefined, motivo: string) {
  handoffs.set(from, Date.now() + HANDOFF_MS);
  const owner = process.env.OWNER_WHATSAPP;
  if (owner) {
    await sendText(owner, `🔔 Cliente aguardando atendimento: ${name ?? 'sem nome'} (wa.me/${from})\nMotivo: ${motivo}`);
  }
}

export async function handleMessage(m: IncomingMessage): Promise<void> {
  const { from, name } = m;
  const text = m.text?.trim();
  const cmd = text ? norm(text) : '';

  if (['menu', 'inicio', 'voltar', '0'].includes(cmd)) {
    handoffs.delete(from);
    resetHistory(from);
    return void (await sendText(from, menu(name)));
  }

  const until = handoffs.get(from);
  if (until && until > Date.now()) return; // um humano está cuidando
  handoffs.delete(from);

  // Arquivos, fotos, áudios, localização…: o bot não interpreta, passa para a equipe.
  if (!text) {
    await handoff(from, name, `enviou ${m.type}`);
    return void (await sendText(from, 'Recebi! 👍 Vou passar para a equipe dar uma olhada e já te respondemos.'));
  }

  const firstContact = !greeted.has(from) || Date.now() - greeted.get(from)! > 12 * 3600_000;
  if (firstContact && (cmd.length <= 12 || /^(oi|ola|bom dia|boa tarde|boa noite|e ai)/.test(cmd))) {
    greeted.set(from, Date.now());
    return void (await sendText(from, menu(name)));
  }
  greeted.set(from, Date.now());

  switch (cmd) {
    case '1': return void (await sendText(from, productList()));
    case '2':
      return void (await sendText(from, `📍 ${STORE.address}\n🕒 ${STORE.hoursText}\n📸 Instagram ${STORE.instagram}\n\nDigite *menu* para voltar.`));
    case '3':
      await handoff(from, name, 'quer orçamento/pedido');
      return void (await sendText(from, 'Perfeito! Me conta o que você precisa (produto, quantidade, tamanho) e, se tiver, mande a arte. Já chamei a equipe para te atender. 🙌'));
    case '4':
      await handoff(from, name, 'pediu atendente');
      return void (await sendText(from, isOpenNow()
        ? 'Certo! Já avisei a equipe, em instantes alguém responde. 🙂'
        : `Certo! Avisei a equipe. Estamos fora do horário agora (${STORE.hoursText}); respondemos assim que abrirmos.`));
  }

  const { reply, handoff: needsHuman } = await askClaude(from, text);
  await sendText(from, reply);
  if (needsHuman) await handoff(from, name, text.slice(0, 120));
}
