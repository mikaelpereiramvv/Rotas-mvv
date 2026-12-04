-- Rotas do Transporte | MVV — banco opcional no Supabase (plano gratuito).
-- Execute este arquivo inteiro no SQL Editor do projeto (Dashboard → SQL Editor → New query → Run).
-- Pode ser executado de novo sem perder dados (comandos idempotentes).
--
-- Modelo: um único documento JSON com todos os cadastros (linha id = 'principal').
-- O app usa a API REST (PostgREST) com a chave pública + o token do usuário logado (Supabase Auth).
--
-- SEGURANÇA
-- * A chave anon/publishable é PÚBLICA (fica no navegador). Quem protege os dados é o RLS abaixo:
--   visitantes anônimos não leem nem gravam nada; só usuários autenticados.
-- * "Autenticado" significa qualquer conta do projeto. Por isso DESATIVE o cadastro público:
--   Authentication → Sign In / Providers → desligue "Allow new users to sign up"
--   e crie as contas da equipe manualmente (Authentication → Users → Add user).
-- * Nunca coloque a chave secreta (secret / service_role) no app.

create table if not exists public.mvv_estado (
  id text primary key default 'principal' check (id = 'principal'),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 5 * 1024 * 1024),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id) on delete set null
);

comment on table public.mvv_estado is 'Documento completo dos cadastros do app Rotas MVV (sincronização opcional).';

-- atualizado_em é sempre definido pelo servidor (base da verificação de conflitos do app).
create or replace function public.mvv_estado_carimbo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end;
$$;

drop trigger if exists mvv_estado_carimbo on public.mvv_estado;
create trigger mvv_estado_carimbo
  before insert or update on public.mvv_estado
  for each row execute function public.mvv_estado_carimbo();

-- Row Level Security: ligado e sem nenhuma permissão para o papel anon.
alter table public.mvv_estado enable row level security;
revoke all on table public.mvv_estado from anon;
grant select, insert, update on table public.mvv_estado to authenticated;

drop policy if exists "mvv_estado: leitura autenticada" on public.mvv_estado;
create policy "mvv_estado: leitura autenticada" on public.mvv_estado
  for select to authenticated
  using (true);

drop policy if exists "mvv_estado: inclusão autenticada" on public.mvv_estado;
create policy "mvv_estado: inclusão autenticada" on public.mvv_estado
  for insert to authenticated
  with check (id = 'principal');

drop policy if exists "mvv_estado: alteração autenticada" on public.mvv_estado;
create policy "mvv_estado: alteração autenticada" on public.mvv_estado
  for update to authenticated
  using (true)
  with check (id = 'principal');

-- Sem política de DELETE: ninguém apaga o documento pela API.

-- OPCIONAL — restringir a uma lista de e-mails (além de desativar o cadastro público).
-- Descomente e ajuste os e-mails; as políticas acima passam a exigir que o usuário esteja na lista.
--
-- create table if not exists public.mvv_equipe (email text primary key);
-- alter table public.mvv_equipe enable row level security;  -- sem políticas: invisível pela API
-- insert into public.mvv_equipe (email) values ('pessoa1@empresa.com.br'), ('pessoa2@empresa.com.br')
--   on conflict do nothing;
-- create or replace function public.mvv_na_equipe() returns boolean
--   language sql stable security definer set search_path = '' as $$
--   select exists (select 1 from public.mvv_equipe where email = (auth.jwt() ->> 'email'));
-- $$;
-- alter policy "mvv_estado: leitura autenticada" on public.mvv_estado using (public.mvv_na_equipe());
-- alter policy "mvv_estado: inclusão autenticada" on public.mvv_estado with check (id = 'principal' and public.mvv_na_equipe());
-- alter policy "mvv_estado: alteração autenticada" on public.mvv_estado using (public.mvv_na_equipe()) with check (id = 'principal' and public.mvv_na_equipe());
