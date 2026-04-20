-- ============================================================
-- Streamer Control Center — Supabase Schema
-- Run this in the Supabase SQL Editor
-- ============================================================

-- 1. STREAMS
create table if not exists streams (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  date date not null,
  group_name text,
  group_color text,
  description text,
  tags text[],
  micro_activities jsonb default '[]',
  completed boolean default false,
  created_at timestamptz default now()
);

alter table streams enable row level security;

create policy "Users can manage their own streams"
  on streams for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. DEBRIEFS
create table if not exists debriefs (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  stream_id uuid references streams(id) on delete cascade,
  avg_ccv integer,
  peak_viewers integer,
  new_subs integer,
  rating integer check (rating >= 1 and rating <= 10),
  notes text,
  created_at timestamptz default now()
);

alter table debriefs enable row level security;

create policy "Users can manage their own debriefs"
  on debriefs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. SETUP GOALS
create table if not exists setup_goals (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  category text,
  target_amount numeric not null default 0,
  saved_amount numeric not null default 0,
  created_at timestamptz default now()
);

alter table setup_goals enable row level security;

create policy "Users can manage their own goals"
  on setup_goals for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. SOLO IDEAS
create table if not exists solo_ideas (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  category text,
  notes text,
  created_at timestamptz default now()
);

alter table solo_ideas enable row level security;

create policy "Users can manage their own ideas"
  on solo_ideas for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================
-- TikTok Analytics
-- ============================================================

-- Cuentas de TikTok del usuario
create table if not exists tiktok_accounts (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  username text not null,
  followers integer,
  account_type text check (account_type in ('Principal', 'Pruebas', 'Respaldo')),
  is_active boolean default true,
  created_at timestamptz default now()
);

-- Estadísticas semanales por cuenta
create table if not exists tiktok_weekly_stats (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  account_id uuid references tiktok_accounts(id) on delete cascade not null,
  week_start date not null,
  week_end date not null,
  videos_published integer,
  total_views integer,
  total_likes integer,
  total_shares integer,
  total_comments integer,
  new_followers integer,
  best_video_title text,
  best_video_views integer,
  created_at timestamptz default now(),
  unique(account_id, week_start)
);

create index if not exists idx_tiktok_stats_user    on tiktok_weekly_stats(user_id);
create index if not exists idx_tiktok_stats_account on tiktok_weekly_stats(account_id);

alter table tiktok_accounts     enable row level security;
alter table tiktok_weekly_stats enable row level security;

create policy "Users can manage their own TikTok accounts"
  on tiktok_accounts for all using (auth.uid() = user_id);

create policy "Users can manage their own TikTok stats"
  on tiktok_weekly_stats for all using (auth.uid() = user_id);

-- ============================================================
-- TikTok Videos (per-video tracking — replaces weekly_stats)
-- ============================================================
create table if not exists tiktok_videos (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  account_id uuid references tiktok_accounts(id) on delete cascade not null,
  title text not null,
  published_date date not null,
  week_start date not null,
  views integer default 0,
  likes integer default 0,
  shares integer default 0,
  comments integer default 0,
  video_type text default 'Otro',
  notes text,
  created_at timestamptz default now()
);

create index if not exists idx_tiktok_videos_user    on tiktok_videos(user_id);
create index if not exists idx_tiktok_videos_account on tiktok_videos(account_id);
create index if not exists idx_tiktok_videos_week    on tiktok_videos(week_start);

alter table tiktok_videos enable row level security;
create policy "Users can manage their own TikTok videos"
  on tiktok_videos for all using (auth.uid() = user_id);
