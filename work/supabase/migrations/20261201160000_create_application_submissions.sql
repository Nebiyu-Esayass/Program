create table if not exists public.application_submissions (
  id text primary key,
  submitted_at timestamptz not null,
  name text not null,
  gender text not null,
  birthday date not null,
  birthplace text not null,
  region text not null,
  zone text not null,
  district text not null,
  house text not null,
  phone text not null,
  identity text not null,
  photo_name text,
  photo_type text,
  photo_size bigint,
  photo_path text,
  created_at timestamptz not null default now()
);

alter table public.application_submissions enable row level security;

create policy "Allow public application inserts"
on public.application_submissions
for insert
to anon
with check (true);

insert into storage.buckets (id, name, public)
values ('application-photos', 'application-photos', false)
on conflict (id) do nothing;

create policy "Allow public application photo uploads"
on storage.objects
for insert
to anon
with check (bucket_id = 'application-photos');
