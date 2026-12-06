-- Minhas análises na nuvem (Fase 2). Rode uma vez no Supabase: SQL Editor > New query > Run.
-- Cada pessoa só vê, cria, altera e apaga as próprias análises (RLS).
-- Só vão para cá dados agregados (ano, local, casos ou valores) e as opções da análise.
-- Comparações de grupos (uma linha por pessoa) ficam só no navegador.

create table if not exists public.analises (
  user_id       uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  id            text        not null,
  nome          text        not null,
  modo          text        not null,
  dados         jsonb       not null,   -- { arquivo, locais, registros, meta, opcoes }
  criada_em     timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  excluida_em   timestamptz,            -- exclusão "mole": avisa os outros aparelhos
  primary key (user_id, id),
  constraint analises_modo_ok check (modo in ('contagens', 'indicador')),
  constraint analises_tamanho_ok check (pg_column_size(dados) < 2000000)
);

create index if not exists analises_por_usuario on public.analises (user_id, atualizada_em desc);

alter table public.analises enable row level security;

drop policy if exists "dono lê" on public.analises;
drop policy if exists "dono cria" on public.analises;
drop policy if exists "dono altera" on public.analises;
drop policy if exists "dono apaga" on public.analises;

create policy "dono lê" on public.analises for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "dono cria" on public.analises for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "dono altera" on public.analises for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dono apaga" on public.analises for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Quem está logado pode usar a tabela (o RLS acima limita às próprias linhas).
-- Projetos novos do Supabase não dão essa permissão sozinhos às tabelas criadas por SQL.
grant select, insert, update, delete on public.analises to authenticated;

-- Quem não está logado não tem acesso nenhum
revoke all on public.analises from anon;
