import { STORE, products, productLine, isOpenNow } from './catalog.ts';
import { askClaude, resetHistory } from './ai.ts';
import { sendText } from './whatsapp.ts';
import type { IncomingMessage } from './whatsapp.ts';

// Conversas entregues a um humano: o bot fica calado até expirar ou o cliente digitar "menu".
const handoffs = new Map<string, number>();
const HANDOFF_MS = Number(process.env.HANDOFF_HOURS ?? 4) * 3600_000;
const greeted = new Map<string, number>();

const DAY_MS = 24 * 3600_000;
/** LGPD: não guarda nada além do necessário. Limpa números antigos dos mapas a cada hora. */
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of handoffs) if (v < now) handoffs.delete(k);
  for (const [k, v] of greeted) if (now - v > DAY_MS) greeted.delete(k);
}, 3600_000).unref();

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').trim();

function menu(name?: string): string {
  const hi = name ? `Olá, ${name.split(' ')[0]}!` : 'Olá!';
  const aberto = isOpenNow() ? '' : `\n_Agora estamos fora do horário (${STORE.hoursText}), mas respondemos assim que abrirmos._\n`;
  return `${hi} Eu sou o assistente virtual da *${STORE.name}* 👋
_Sou uma inteligência artificial e posso errar. Preço final e prazo são sempre confirmados por uma pessoa da equipe._${aberto}
Responda com um número:

*1* – Produtos e preços
*2* – Horário e endereço
*3* – Fazer orçamento ou pedido
*4* – Falar com uma pessoa (sem inteligência artificial)

Ou é só escrever sua dúvida que eu respondo.
Privacidade: ${STORE.privacyUrl}`;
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

  // Pedidos de direitos do consumidor e do titular: sempre vão para uma pessoa, mesmo com o bot pausado.
  if (/^(sair|parar|stop|descadastrar)\b/.test(cmd)) {
    await handoff(from, name, 'PEDIU PARA NÃO RECEBER PROMOÇÕES: tire este número da lista de promoções (LGPD art. 8º, § 5º)');
    return void (await sendText(from, 'Pronto! Você não vai mais receber promoções da ClubGraf. Seus pedidos e avisos de pedido continuam normalmente. 👍'));
  }
  if (cmd === 'privacidade' || cmd === 'meus dados' || cmd === 'lgpd') {
    await handoff(from, name, 'pedido de privacidade/LGPD (cópia, correção ou exclusão de dados): responder em até 15 dias');
    return void (await sendText(from, `Sua privacidade importa pra gente. Política: ${STORE.privacyUrl}\n\nSe quiser uma cópia, correção ou exclusão dos seus dados, me diga aqui. Já avisei a equipe, que responde em até 15 dias, sem custo.`));
  }
  if (cmd.startsWith('arrependimento') || cmd.startsWith('denuncia')) {
    const arrep = cmd.startsWith('arrependimento');
    await handoff(from, name, arrep ? 'ARREPENDIMENTO (CDC art. 49): cliente quer desistir da compra em até 7 dias' : 'DENÚNCIA de conteúdo ou direito autoral');
    return void (await sendText(from, arrep
      ? 'Recebemos o seu pedido de arrependimento ✅. Uma pessoa da equipe vai confirmar o número do pedido e combinar a devolução do valor.'
      : 'Recebemos a sua denúncia ✅. Uma pessoa da equipe vai analisar e responder em até 5 dias úteis.'));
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
