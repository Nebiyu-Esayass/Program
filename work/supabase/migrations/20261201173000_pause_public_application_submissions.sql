begin;

alter table public.application_submissions enable row level security;

drop policy if exists "Allow public application inserts"
on public.application_submissions;

revoke all on table public.application_submissions
from public, anon, authenticated;

update storage.buckets
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp'
  ]
where id = 'application-photos';

drop policy if exists "Allow public application photo uploads"
on storage.objects;

commit;
