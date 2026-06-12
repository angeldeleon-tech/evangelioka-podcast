-- Noti-KAS · esquema de Supabase
-- Ejecutar una vez en el proyecto de Supabase (SQL Editor).

-- Contenido del día (el "guion" en JSON) + estado de revisión/publicación
create table if not exists notikas_messages (
  id             uuid primary key default gen_random_uuid(),
  scheduled_date date unique,            -- "2026-06-12" (idempotencia por día)
  date_label     text,                   -- "viernes, 12 de junio de 2026"
  content        jsonb not null,         -- { titular, noticias[], tips, clima, frase, dato_curioso, reflexion }
  categories     jsonb default '[]',     -- rubros (ids) usados ese día
  status         text default 'review',  -- 'review' | 'published' | 'held'
  edited         boolean default false,  -- true si se editó a mano en el panel
  review_until   timestamptz,            -- fin de la ventana de revisión (hora de publicación)
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

-- Episodios (audio publicado). Solo se crean al PUBLICAR.
create table if not exists notikas_episodes (
  id           uuid primary key default gen_random_uuid(),
  message_id   uuid references notikas_messages(id) on delete set null,
  title        text,
  audio_url    text,
  image_url    text,
  duration_s   integer,
  file_size_b  integer,
  episode_num  integer,
  published_at timestamptz default now()
);

-- Plan por día (override de rubros para una fecha concreta)
create table if not exists notikas_day_plan (
  id          uuid primary key default gen_random_uuid(),
  the_date    date unique,               -- fecha del override
  categories  jsonb default '[]',        -- ids de rubros para ese día
  note        text,
  updated_at  timestamptz default now()
);

-- Bitácora de ejecuciones (diagnóstico)
create table if not exists notikas_logs (
  id         uuid primary key default gen_random_uuid(),
  type       text,                       -- 'build' | 'publish' | ...
  message_id uuid references notikas_messages(id) on delete set null,
  status     text,                       -- 'success' | 'error'
  summary    text,
  details    jsonb,
  created_at timestamptz default now()
);

-- Ajustes clave/valor (plantilla semanal, minutos de revisión, voz, etc.)
create table if not exists notikas_settings (
  id         uuid primary key default gen_random_uuid(),
  key        text unique,
  value      text,                       -- JSON serializado
  updated_at timestamptz default now()
);

-- Storage: crear un bucket PÚBLICO llamado "notikas" (o el de NOTIKAS_BUCKET):
--   insert into storage.buckets (id, name, public) values ('notikas','notikas', true)
--   on conflict (id) do update set public = true;
