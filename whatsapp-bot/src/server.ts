import { createServer } from 'node:http';
import { parseWebhook, validSignature, markReadTyping, sendText } from './whatsapp.ts';
import { handleMessage } from './bot.ts';

const PORT = Number(process.env.PORT ?? 3000);
const seen = new Set<string>(); // a Meta pode reenviar o mesmo webhook
const MAX_BODY = 1_000_000;

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200).end('ok');
    return;
  }

  // Verificação do webhook (configuração no painel da Meta)
  if (req.method === 'GET' && url.pathname === '/webhook') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe'
      && url.searchParams.get('hub.verify_token') === process.env.WHATSAPP_VERIFY_TOKEN;
    res.writeHead(ok ? 200 : 403).end(ok ? url.searchParams.get('hub.challenge') ?? '' : 'forbidden');
    return;
  }

  if (req.method === 'POST' && url.pathname === '/webhook') {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of req) {
      size += (c as Buffer).length;
      if (size > MAX_BODY) return void res.writeHead(413).end();
      chunks.push(c as Buffer);
    }
    const raw = Buffer.concat(chunks);
    if (!validSignature(raw, req.headers['x-hub-signature-256'] as string | undefined)) {
      return void res.writeHead(401).end();
    }
    res.writeHead(200).end(); // responde já; o processamento segue em segundo plano

    let payload: unknown;
    try { payload = JSON.parse(raw.toString('utf8')); } catch { return; }
    for (const m of parseWebhook(payload)) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      if (seen.size > 5000) seen.delete(seen.values().next().value!);
      void markReadTyping(m.id);
      handleMessage(m).catch(async (err) => {
        console.error('Erro ao tratar mensagem', m.id, err);
        await sendText(m.from, 'Ops, tive um probleminha aqui. Já chamei a equipe para te ajudar! 🙏').catch(() => {});
      });
    }
    return;
  }

  res.writeHead(404).end();
}).listen(PORT, () => console.log(`Bot ClubGraf ouvindo na porta ${PORT}`));

process.on('unhandledRejection', (err) => console.error('unhandledRejection', err));
