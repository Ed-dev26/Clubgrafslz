-- CreateEnum
CREATE TYPE "LgpdTipo" AS ENUM ('ACESSO', 'CORRECAO', 'EXCLUSAO', 'REVOGAR_CONSENTIMENTO', 'INFORMACAO');

-- CreateEnum
CREATE TYPE "LgpdCanal" AS ENUM ('WHATSAPP', 'BALCAO', 'EMAIL', 'TELEFONE');

-- CreateEnum
CREATE TYPE "LgpdStatus" AS ENUM ('ABERTO', 'CONCLUIDO');

-- CreateTable
CREATE TABLE "backup_runs" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ok" BOOLEAN NOT NULL,
    "manual" BOOLEAN NOT NULL DEFAULT false,
    "byName" TEXT,
    "file" TEXT,
    "sizeBytes" BIGINT,
    "seconds" INTEGER,
    "copyPc" BOOLEAN NOT NULL DEFAULT false,
    "copyHd" BOOLEAN NOT NULL DEFAULT false,
    "copyCloud" BOOLEAN NOT NULL DEFAULT false,
    "error" TEXT,

    CONSTRAINT "backup_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lgpd_requests" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "customerId" TEXT,
    "titular" TEXT NOT NULL,
    "tipo" "LgpdTipo" NOT NULL,
    "canal" "LgpdCanal" NOT NULL,
    "detalhes" TEXT NOT NULL,
    "abertoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prazo" TIMESTAMP(3) NOT NULL,
    "status" "LgpdStatus" NOT NULL DEFAULT 'ABERTO',
    "resposta" TEXT,
    "concluidoEm" TIMESTAMP(3),
    "porNome" TEXT NOT NULL,
    "concluidoPorNome" TEXT,
    "anonimizado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "lgpd_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "backup_runs_at_idx" ON "backup_runs"("at");

-- CreateIndex
CREATE UNIQUE INDEX "lgpd_requests_number_key" ON "lgpd_requests"("number");

-- CreateIndex
CREATE INDEX "lgpd_requests_status_prazo_idx" ON "lgpd_requests"("status", "prazo");

-- AddForeignKey
ALTER TABLE "lgpd_requests" ADD CONSTRAINT "lgpd_requests_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Histórico de backup: só inclusão.
CREATE OR REPLACE FUNCTION backup_runs_imutavel() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'backup_runs é somente leitura (operação % bloqueada)', TG_OP;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER backup_runs_sem_update BEFORE UPDATE OR DELETE ON "backup_runs"
  FOR EACH ROW EXECUTE FUNCTION backup_runs_imutavel();

-- LGPD: a auditoria continua sem aceitar alteração, com UMA exceção controlada:
-- apagar dados pessoais de um cliente anonimizado (nome, e-mail, cidade, finais de CPF e telefone).
-- Só a função lgpd_redigir_auditoria (dona do banco) consegue, e só para TIRAR campos, nunca mudar ou acrescentar.
CREATE OR REPLACE FUNCTION audit_log_imutavel() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND current_setting('crm.lgpd_redacao', true) = 'on'
     AND NEW.id = OLD.id AND NEW.at = OLD.at AND NEW.action = OLD.action AND NEW.entity = OLD.entity
     AND NEW."entityId" IS NOT DISTINCT FROM OLD."entityId" AND NEW."userId" IS NOT DISTINCT FROM OLD."userId"
     AND NEW."userName" IS NOT DISTINCT FROM OLD."userName" AND NEW.ip IS NOT DISTINCT FROM OLD.ip
     AND (NEW.before IS NULL OR NEW.before <@ OLD.before)
     AND (NEW.after IS NULL OR NEW.after <@ OLD.after) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_log é somente leitura (operação % bloqueada)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION lgpd_redigir_json(j jsonb, top boolean) RETURNS jsonb AS $$
  SELECT CASE WHEN j IS NULL OR jsonb_typeof(j) <> 'object' THEN j ELSE
    (CASE WHEN top THEN j - ARRAY['name','email','city','documentLast4','phoneLast4','titular'] ELSE j END) #- '{customer,name}'
  END;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION lgpd_redigir_auditoria(cid text) RETURNS integer
SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  PERFORM set_config('crm.lgpd_redacao', 'on', true);
  UPDATE audit_log a
     SET before = lgpd_redigir_json(a.before, a.entity = 'customer'),
         after  = lgpd_redigir_json(a.after,  a.entity = 'customer')
   WHERE (a.entity = 'customer' AND a."entityId" = cid)
      OR a.before->>'customerId' = cid OR a.after->>'customerId' = cid;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('crm.lgpd_redacao', 'off', true);
  RETURN n;
END;
$$ LANGUAGE plpgsql;
REVOKE ALL ON FUNCTION lgpd_redigir_auditoria(text) FROM PUBLIC;
