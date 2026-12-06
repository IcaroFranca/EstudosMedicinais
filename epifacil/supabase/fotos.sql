-- Fotos de perfil. Rode uma vez no Supabase: SQL Editor > New query > Run.
-- Cada pessoa guarda a própria foto em fotos/<id da conta>/foto.webp (quadrado de 256 px).
-- O balde é público para leitura (a foto aparece só pelo link, que fica no perfil da conta);
-- enviar, trocar e apagar, só a própria pessoa, na própria pasta (RLS).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fotos: dono lê" on storage.objects;
drop policy if exists "fotos: dono envia" on storage.objects;
drop policy if exists "fotos: dono troca" on storage.objects;
drop policy if exists "fotos: dono apaga" on storage.objects;

-- Ler pela API (o upsert confere se o arquivo já existe); o link público não passa por aqui.
create policy "fotos: dono lê" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: dono troca" on storage.objects for update to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fotos: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);
