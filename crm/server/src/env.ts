import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_DATABASE_URL: z.string().min(1),
  PG_BIN: z.string().optional().default(''),
  DATA_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'DATA_KEY precisa ter 32 bytes em base64'),
  BACKUP_PASSWORD: z.string().min(8, 'BACKUP_PASSWORD precisa ter 8+ caracteres'),
  BACKUP_DIR: z.string().default('./backups'),
  // 2ª cópia: HD externo. 3ª cópia: pasta do Google Drive para computador (fora da gráfica). Vazias = não configuradas.
  BACKUP_COPY_DIR: z.string().optional().default(''),
  BACKUP_CLOUD_DIR: z.string().optional().default(''),
  // Banco separado para o teste semanal de restauração. Vazio = clubgraf_verificacao no mesmo servidor.
  VERIFY_DATABASE_URL: z.string().optional().default(''),
  PORT: z.coerce.number().int().default(3000),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('production'),
  LOG_DIR: z.string().default('./logs'),
  // Sentry (sentry.io): vazio = desligado. Só funciona se o PC servidor tiver internet.
  SENTRY_DSN: z.string().optional().default(''),
  SENTRY_DSN_WEB: z.string().optional().default(''),
  // Caixa na nuvem (links de orçamento e recibo para o cliente). Vazias = envios ficam na fila.
  CLOUD_BOX_URL: z.string().url('CLOUD_BOX_URL precisa ser um endereço https://').optional().or(z.literal('')).default(''),
  CLOUD_BOX_KEY: z.string().optional().default(''),
  // Navegador para gerar PDF. Vazio = acha o Microsoft Edge sozinho.
  PDF_BROWSER: z.string().optional().default(''),
  /** Tempo máximo para o navegador gerar um PDF (PC lento na primeira vez pode precisar de mais). */
  PDF_TIMEOUT_MS: z.coerce.number().int().min(5000).max(300000).default(45000),
  // E-mail pelo Gmail da gráfica (senha de app, não a senha normal). Vazias = envio por e-mail fica na fila.
  GMAIL_USER: z.string().optional().default(''),
  GMAIL_APP_PASSWORD: z.string().optional().default(''),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('\nConfiguração inválida no arquivo .env:');
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  console.error('Veja o modelo em server/.env.example\n');
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
