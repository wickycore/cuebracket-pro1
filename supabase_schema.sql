create table if not exists tournaments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  name text not null,
  slug text unique not null,
  type text not null check (type in ('single','double')),
  race_to int default 5,
  status text default 'live',
  admin_key text not null
);

create table if not exists matches (
  id text primary key,
  tournament_id uuid references tournaments(id) on delete cascade,
  bracket text not null,
  round int not null,
  position int not null,
  match_no int not null,
  p1 text default 'TBD',
  p2 text default 'TBD',
  s1 text default '',
  s2 text default '',
  winner text default '',
  status text default 'pending',
  race_to int default 5
);

alter table tournaments enable row level security;
alter table matches enable row level security;

drop policy if exists "public read tournaments" on tournaments;
drop policy if exists "public create tournaments" on tournaments;
drop policy if exists "public read matches" on matches;
drop policy if exists "public write matches" on matches;

create policy "public read tournaments" on tournaments for select using (true);
create policy "public create tournaments" on tournaments for insert with check (true);
create policy "public read matches" on matches for select using (true);
create policy "public write matches" on matches for all using (true) with check (true);

alter publication supabase_realtime add table tournaments;
alter publication supabase_realtime add table matches;
