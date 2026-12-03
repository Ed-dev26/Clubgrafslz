/**
 * Coloca os 46 produtos reais da ClubGraf no banco, sem preço (a gráfica preenche em Produtos).
 * Roda no instalador. Só importa se ainda não existe nenhum produto: assim, rodar de novo
 * não traz de volta um produto que a gráfica apagou nem mexe em preço já cadastrado.
 */
import { PrismaClient } from '@prisma/client';
import { env } from '../src/env.js';
import { REAL_PRODUCTS } from '../src/data/realProducts.js';

const LEAD: Record<string, number> = { 'Lonas e Banners': 2, Adesivos: 2, 'Placas e Displays': 3, 'Plotagem e Impressão': 1, 'Blocos, Agendas e Cadernos': 7, 'Camisas e Bonés': 5, Brindes: 5, 'Cartões e Panfletos': 3 };

const prisma = new PrismaClient({ datasourceUrl: env.DIRECT_DATABASE_URL });
try {
  const existing = await prisma.product.count();
  if (existing > 0) {
    console.log(`Produtos: já existem ${existing} no cadastro, nada foi importado.`);
  } else {
    await prisma.$transaction(async (tx) => {
      for (const p of REAL_PRODUCTS) {
        const id = (await tx.product.create({ data: { name: p.name, category: p.category, unit: p.unit, priceCents: null, costCents: null, leadDays: LEAD[p.category] ?? 3 } })).id;
        await tx.auditLog.create({ data: { userName: 'Instalador', action: 'produto_criado', entity: 'product', entityId: id, after: { nome: p.name, origem: 'lista da gráfica' } } });
      }
    });
    console.log(`Produtos: ${REAL_PRODUCTS.length} produtos da ClubGraf importados (sem preço). Preencha os preços em Produtos.`);
  }
} finally {
  await prisma.$disconnect();
}
