/**
 * Dados FICTÍCIOS para testar o CRM. Não use em produção com dados reais.
 * Rode: npm run db:seed
 */
import { PrismaClient, type OrderStatus, type PaymentMethod } from '@prisma/client';
import { encrypt, blindIndex, phoneTailIndex } from '../src/lib/crypto.js';
import { hashPassword } from '../src/lib/password.js';
import { env } from '../src/env.js';

if (env.NODE_ENV === 'production' && !process.argv.includes('--forcar')) {
  console.error('Seed bloqueado em produção (ele cria dados de exemplo). Use --forcar só num banco de teste.');
  process.exit(1);
}

// Usa o dono do banco: limpar os dados de exemplo exige desligar gatilhos por um instante.
const prisma = new PrismaClient({ datasourceUrl: env.DIRECT_DATABASE_URL });

// Gerador pseudoaleatório com semente fixa: os dados saem sempre iguais.
let s = 20261129;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

function cpf(): string {
  const n = Array.from({ length: 9 }, () => int(0, 9));
  for (const len of [9, 10]) {
    const sum = n.reduce((acc, d, i) => acc + d * (len + 1 - i), 0);
    n.push(((sum * 10) % 11) % 10);
  }
  return n.join('');
}
function cnpj(): string {
  const n = [...Array.from({ length: 8 }, () => int(0, 9)), 0, 0, 0, 1];
  for (const w of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const r = w.reduce((acc, wi, i) => acc + n[i]! * wi, 0) % 11;
    n.push(r < 2 ? 0 : 11 - r);
  }
  return n.join('');
}

const PRODUCTS = [
  ['Camiseta Personalizada', 'Camisas e Bonés', 4990, 2200, 5],
  ['Nome e Número em Camisa de Clube', 'Camisas e Bonés', 3500, 1200, 3],
  ['Boné Personalizado', 'Camisas e Bonés', 3990, 1800, 5],
  ['Impressão de Fotos A4 até A1', 'Impressão e Fotos', 990, 300, 1],
  ['Revelação de Fotografias (20 un.)', 'Impressão e Fotos', 2490, 900, 1],
  ['Cartão de Visita (500 un.)', 'Cartão de Visita', 6990, 2500, 3],
  ['Cartão de Visita (1000 un.)', 'Cartão de Visita', 9990, 3600, 3],
  ['Adesivos Personalizados (100 un.)', 'Adesivos e Etiquetas', 3990, 1300, 3],
  ['Etiquetas Escolares (cartela)', 'Adesivos e Etiquetas', 2490, 700, 2],
  ['Banner em Lona', 'Banners e Placas', 5990, 2400, 2],
  ['Placa em PVC/ACM', 'Banners e Placas', 8990, 4000, 4],
  ['Panfletos e Folders (1000 un.)', 'Blocos e Cardápios', 14990, 6500, 4],
  ['Bloco de Pedidos e Comandas (5 un.)', 'Blocos e Cardápios', 6990, 2600, 3],
  ['Cardápio (5 un.)', 'Blocos e Cardápios', 7990, 3000, 3],
  ['Agenda Capa Dura', 'Blocos e Cardápios', 6990, 3100, 7],
  ['Plotagem de Projetos (folha)', 'Plotagem', 1200, 400, 1],
  ['Troféu em Acrílico', 'Brindes e Troféus', 5990, 2500, 5],
  ['Placa de Homenagem', 'Brindes e Troféus', 8990, 3800, 5],
  ['Necessaire com Nome', 'Brindes e Troféus', 3990, 1700, 5],
  ['Caixas Cartonadas (50 un.)', 'Caixas e Embalagens', 18990, 9000, 7],
] as const;

const PEOPLE = [
  'Ana Beatriz Souza', 'Carlos Henrique Lima', 'Juliana Ferreira', 'Marcos Vinícius Rocha', 'Patrícia Gomes',
  'Rafael Albuquerque', 'Fernanda Castro', 'Lucas Martins', 'Camila Ribeiro', 'Thiago Nogueira',
  'Larissa Mendes', 'Bruno Carvalho', 'Aline Pereira', 'Diego Santos',
];
const COMPANIES = [
  'Padaria Pão Dourado', 'Escola Pequeno Saber', 'Açaí da Ilha', 'Academia Força Total', 'Restaurante Sabor Maranhense',
  'Clínica Sorriso Leve', 'Barbearia Navalha de Ouro', 'Imobiliária Lagoa', 'Pet Shop Patinhas', 'Igreja Nova Aliança',
];
const CITIES = ['São Luís', 'São Luís', 'São Luís', 'São José de Ribamar', 'Paço do Lumiar', 'Raposa'];
const METHODS: PaymentMethod[] = ['PIX', 'PIX', 'PIX', 'DINHEIRO', 'CARTAO_CREDITO', 'CARTAO_DEBITO'];

async function main() {
  console.log('Limpando dados de exemplo anteriores...');
  // Os gatilhos de segurança impedem apagar lançamentos e auditoria. Num banco de TESTE o dono das tabelas
  // pode desligá-los por um instante para limpar tudo. O usuário do sistema (clubgraf_app) não tem essa permissão.
  await prisma.$transaction([
    prisma.$executeRawUnsafe(`ALTER TABLE audit_log DISABLE TRIGGER USER`),
    prisma.$executeRawUnsafe(`ALTER TABLE financial_entries DISABLE TRIGGER USER`),
    prisma.$executeRawUnsafe(
      `TRUNCATE audit_log, order_events, financial_entries, order_items, orders, products, customers, sessions, users, settings RESTART IDENTITY CASCADE`,
    ),
    prisma.$executeRawUnsafe(`ALTER TABLE audit_log ENABLE TRIGGER USER`),
    prisma.$executeRawUnsafe(`ALTER TABLE financial_entries ENABLE TRIGGER USER`),
  ]);

  const demoPassword = await hashPassword('Demo2026clubgraf');
  const users = [
    ['Edvan', 'admin@clubgraf.local', 'ADMIN'],
    ['Joana Financeiro', 'financeiro@clubgraf.local', 'FINANCEIRO'],
    ['Pedro Atendimento', 'atendimento@clubgraf.local', 'ATENDIMENTO'],
    ['Rita Produção', 'producao@clubgraf.local', 'PRODUCAO'],
  ] as const;
  const created: Awaited<ReturnType<typeof prisma.user.create>>[] = [];
  for (const [name, email, role] of users) {
    created.push(await prisma.user.create({ data: { name, email, role, passwordHash: demoPassword, mustChangePassword: false } }));
  }
  const admin = created[0]!;

  const products: Awaited<ReturnType<typeof prisma.product.create>>[] = [];
  for (const [name, category, priceCents, costCents, leadDays] of PRODUCTS) {
    products.push(await prisma.product.create({ data: { name, category, priceCents, costCents, leadDays } }));
  }

  const customers: Awaited<ReturnType<typeof prisma.customer.create>>[] = [];
  const all = [...PEOPLE.map((n) => ['PF', n] as const), ...COMPANIES.map((n) => ['PJ', n] as const)];
  for (const [type, name] of all) {
    const doc = type === 'PF' ? cpf() : cnpj();
    const phone = `98${int(98000, 99999)}${int(1000, 9999)}`;
    const consent = rnd() > 0.4;
    customers.push(
      await prisma.customer.create({
        data: {
          type, name,
          documentEnc: encrypt(doc), documentHash: blindIndex(doc), documentLast4: doc.slice(-4),
          phoneEnc: encrypt(phone), phoneLast4: phone.slice(-4), phoneTailHash: phoneTailIndex(phone),
          email: name.toLowerCase().normalize('NFD').replace(/[^\w\s]/g, '').split(' ').slice(0, 2).join('.') + '@exemplo.com',
          city: pick(CITIES),
          legalBasis: 'CONTRATO',
          marketingConsent: consent,
          consentAt: consent ? new Date() : null,
          createdAt: new Date(Date.now() - int(30, 240) * 86400000),
        },
      }),
    );
  }

  const now = new Date();
  console.log('Criando pedidos e lançamentos dos últimos 6 meses...');
  for (let m = 5; m >= 0; m--) {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const daysInMonth = m === 0 ? now.getDate() : new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
    const ordersThisMonth = int(30, 38) + (5 - m) * 3;
    for (let i = 0; i < ordersThisMonth; i++) {
      const day = int(1, daysInMonth);
      const createdAt = new Date(monthStart.getFullYear(), monthStart.getMonth(), day, int(8, 18), int(0, 59));
      const customer = pick(customers);
      const items = Array.from({ length: int(1, 3) }, () => {
        const p = pick(products);
        return { productId: p.id, quantity: int(1, 4), unitPriceCents: p.priceCents, lead: p.leadDays };
      });
      const totalCents = items.reduce((acc, it) => acc + it.quantity * it.unitPriceCents, 0);
      const ageDays = (now.getTime() - createdAt.getTime()) / 86400000;
      let status: OrderStatus;
      if (ageDays > 6) status = rnd() > 0.06 ? 'ENTREGUE' : 'CANCELADO';
      else status = pick(['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'] as const);
      const lead = Math.max(...items.map((it) => it.lead));
      const order = await prisma.order.create({
        data: {
          customerId: customer.id, status, subtotalCents: totalCents, totalCents, createdAt, createdById: admin.id,
          dueDate: new Date(createdAt.getTime() + lead * 86400000),
          items: { create: items.map(({ lead: _l, ...it }) => it) },
          events: { create: seedHistory(status, createdAt) },
        },
      });
      if (status === 'CANCELADO' || status === 'ORCAMENTO') continue;
      const method = pick(METHODS);
      if (status === 'ENTREGUE') {
        await prisma.financialEntry.create({
          data: {
            kind: 'RECEITA', status: 'PAGO', description: `Pedido #${order.number}`, category: 'Vendas', amountCents: totalCents,
            method, dueDate: createdAt, paidAt: createdAt, customerId: customer.id, orderId: order.id, createdById: admin.id, createdAt,
          },
        });
      } else {
        // Sinal de 50% pago, restante pendente na entrega.
        const half = Math.round(totalCents / 2);
        await prisma.financialEntry.create({
          data: {
            kind: 'RECEITA', status: 'PAGO', description: `Sinal 50% pedido #${order.number}`, category: 'Sinal de pedido', amountCents: half,
            method, dueDate: createdAt, paidAt: createdAt, customerId: customer.id, orderId: order.id, createdById: admin.id, createdAt,
          },
        });
        await prisma.financialEntry.create({
          data: {
            kind: 'RECEITA', status: 'PENDENTE', description: `Restante pedido #${order.number}`, category: 'Vendas',
            amountCents: totalCents - half, dueDate: order.dueDate!, customerId: customer.id, orderId: order.id, createdById: admin.id, createdAt,
          },
        });
      }
    }

    const expenses: [string, string, number, number][] = [
      ['Aluguel da loja', 'Aluguel', 180000, 5],
      ['Energia elétrica', 'Energia', int(42000, 61000), 10],
      ['Internet e telefone', 'Internet e telefone', 14990, 12],
      ['Papel, lona e vinil', 'Insumos (papel, tinta, lona)', int(120000, 210000), 8],
      ['Tintas e toner', 'Insumos (papel, tinta, lona)', int(45000, 90000), 15],
      ['Salários', 'Salários', 320000, 5],
      ['Manutenção de máquinas', 'Manutenção de máquinas', int(0, 1) ? int(15000, 40000) : 0, 20],
      ['Anúncios Instagram', 'Marketing', int(20000, 45000), 18],
    ];
    for (const [description, category, amountCents, day] of expenses) {
      if (!amountCents) continue;
      const due = new Date(`${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}T12:00:00-03:00`);
      const paid = due <= now;
      await prisma.financialEntry.create({
        data: {
          kind: 'DESPESA', status: paid ? 'PAGO' : 'PENDENTE', description, category, amountCents, dueDate: due,
          paidAt: paid ? due : null, method: paid ? pick(['PIX', 'BOLETO', 'TRANSFERENCIA'] as const) : null, createdById: admin.id, createdAt: due,
        },
      });
    }
  }
  // Contas a pagar do próximo mês
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 5);
  await prisma.financialEntry.create({
    data: { kind: 'DESPESA', status: 'PENDENTE', description: 'Aluguel da loja', category: 'Aluguel', amountCents: 180000, dueDate: nextMonth, createdById: admin.id },
  });

  await prisma.setting.create({
    data: { key: 'backup:last', value: { at: new Date(now.getTime() - 14 * 3600000).toISOString(), ok: true, file: 'crm-exemplo.backup', sizeBytes: 2_480_000 } },
  });
  await prisma.auditLog.create({ data: { userId: admin.id, userName: admin.name, action: 'dados_exemplo_criados', entity: 'system' } });

  console.log('Pronto! Usuários de exemplo (senha: Demo2026clubgraf):');
  for (const u of created) console.log(`  ${u.email}  (${u.role})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

/** Histórico de exemplo: uma etapa por vez até a etapa atual. */
function seedHistory(status: OrderStatus, createdAt: Date) {
  const flow = ['ORCAMENTO', 'ARTE', 'APROVACAO', 'PRODUCAO', 'PRONTO', 'ENTREGUE'] as const;
  const ev: { at: Date; userName: string; fromStatus: OrderStatus | null; toStatus: OrderStatus; note?: string }[] = [
    { at: createdAt, userName: 'Administrador', fromStatus: null, toStatus: 'ORCAMENTO' },
  ];
  const at = (k: number) => new Date(createdAt.getTime() + k * 0.4 * 86400000);
  if (status === 'CANCELADO') {
    ev.push({ at: at(1), userName: 'Administrador', fromStatus: 'ORCAMENTO', toStatus: 'CANCELADO', note: 'Cliente desistiu.' });
    return ev;
  }
  for (let k = 1; k <= flow.indexOf(status as (typeof flow)[number]); k++) {
    ev.push({ at: at(k), userName: 'Administrador', fromStatus: flow[k - 1]!, toStatus: flow[k]! });
  }
  return ev;
}
