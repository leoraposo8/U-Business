-- ═══════════════════════════════════════════════════════════════
-- Foguete — tabela de lançamentos (cada foguete = uma linha)
-- ═══════════════════════════════════════════════════════════════

create table if not exists foguete_lancamentos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Identidade do foguete
  proposta_id text,                       -- ex: PROP-1797757616203
  id_foguete text,                        -- col D, ex: 20261220001
  fechamento text,                        -- col C, ex: "2026-12"

  -- Estado do fluxo
  etapa text not null default 'demanda',  -- demanda | execucao | cancelado
  tipo_item text,                         -- col J (PASSAGEM AÉREA, DIÁRIA DE HOSPEDAGEM, etc)
  controle_interno boolean not null default false,

  -- A linha inteira da planilha (todas as colunas da aba Vendas)
  -- Guardamos como jsonb pra flexibilidade; o Python agent escreve na planilha a partir disso
  linha jsonb not null default '{}'::jsonb,

  -- Dados brutos do fluxo (OCR, inputs, screenshots) pra auditoria
  dados_demanda jsonb,
  dados_execucao jsonb,

  -- Quem criou/alterou
  criado_por_email text,
  criado_por_nome text,

  -- Sync com a planilha
  sincronizado_em timestamptz,            -- última vez que o agent escreveu na planilha
  linha_excel int,                        -- número da linha na aba Vendas/Vendas 2027
  aba_excel text,                         -- "Vendas" ou "Vendas 2027"
  revisado_manualmente boolean not null default false,
  revisao_notas text
);

create index if not exists idx_foguete_lancamentos_created on foguete_lancamentos(created_at desc);
create index if not exists idx_foguete_lancamentos_etapa on foguete_lancamentos(etapa);
create index if not exists idx_foguete_lancamentos_proposta on foguete_lancamentos(proposta_id);
create index if not exists idx_foguete_lancamentos_sync on foguete_lancamentos(sincronizado_em) where sincronizado_em is null;

-- updated_at automático
create or replace function foguete_set_updated_at() returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_foguete_lancamentos_updated on foguete_lancamentos;
create trigger trg_foguete_lancamentos_updated
  before update on foguete_lancamentos
  for each row execute function foguete_set_updated_at();

-- RLS
alter table foguete_lancamentos enable row level security;

-- Policy temporária: qualquer autenticado pode ler/escrever
-- (apertamos depois quando tiver roles admin/agente)
drop policy if exists "foguete_lancamentos_authenticated_all" on foguete_lancamentos;
create policy "foguete_lancamentos_authenticated_all" on foguete_lancamentos
  for all to authenticated
  using (true)
  with check (true);

-- Policy anon leitura/escrita (enquanto não tem login no Foguete)
-- TODO: remover quando auth estiver pronto
drop policy if exists "foguete_lancamentos_anon_all" on foguete_lancamentos;
create policy "foguete_lancamentos_anon_all" on foguete_lancamentos
  for all to anon
  using (true)
  with check (true);
