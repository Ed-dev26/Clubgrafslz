/**
 * Cria o primeiro administrador (ou outro admin). Gera uma senha provisória que deve ser trocada no 1º acesso.
 * Uso: npm run create-admin -- "Nome" email@exemplo.com
 */
import { randomBytes } from 'node:crypto';
import { prisma } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/password.js';

if (process.argv.includes('--verificar')) {
  // Usado pelo instalador: responde "sim" se já existe administrador ativo.
  const n = await prisma.user.count({ where: { role: 'ADMIN', active: true } });
  console.log(n > 0 ? 'sim' : 'nao');
  await prisma.$disconnect();
  process.exit(0);
}

const [name, email] = process.argv.slice(2);
if (!name || !email || !email.includes('@')) {
  console.error('Uso: npm run create-admin -- "Seu Nome" seu@email.com');
  process.exit(1);
}
const password = randomBytes(9).toString('base64url') + '7';
const exists = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
if (exists) {
  console.error('Já existe usuário com esse e-mail.');
  process.exit(1);
}
const u = await prisma.user.create({
  data: { name, email: email.toLowerCase(), role: 'ADMIN', passwordHash: await hashPassword(password), mustChangePassword: true },
});
await prisma.auditLog.create({ data: { action: 'usuario_criado', entity: 'user', entityId: u.id, userName: 'instalador' } });
console.log('\nAdministrador criado!');
console.log(`  E-mail: ${u.email}`);
console.log(`  Senha provisória: ${password}`);
console.log('  Anote e troque no primeiro acesso.\n');
await prisma.$disconnect();
