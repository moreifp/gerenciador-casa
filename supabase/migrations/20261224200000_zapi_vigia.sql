-- Vigia da Z-API na nuvem: a função zapi-vigia grava aqui o estado do WhatsApp da casa.
create table if not exists public.zapi_status (
  id bigint generated always as identity primary key,
  checked_at timestamptz not null default now(),
  connected boolean,
  queue integer,
  detail text
);
alter table public.zapi_status enable row level security;
-- Sem políticas: só a função (service role) grava e só o banco lê.
revoke all on public.zapi_status from anon, authenticated;
create index if not exists zapi_status_checked_at_idx on public.zapi_status (checked_at desc);

-- O agendamento (pg_cron "zapi-vigia-hourly", '30 * * * *') foi criado direto no banco,
-- copiando o comando do job flush-whatsapp-queue e trocando o nome da função,
-- porque o comando leva a chave pública e o x-cron-secret (não entram no git).
