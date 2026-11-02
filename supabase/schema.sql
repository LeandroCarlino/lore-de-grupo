create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 50),
  invite_token text not null unique check (char_length(invite_token) = 64),
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 30),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 800),
  category text not null check (category in ('frase', 'momento', 'confesion')),
  created_at timestamptz not null default now(),
  unique (id, group_id)
);

create table if not exists public.memory_reactions (
  group_id uuid not null,
  memory_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('😂', '🫶', '😭')),
  created_at timestamptz not null default now(),
  primary key (memory_id, user_id, emoji),
  foreign key (memory_id, group_id) references public.memories(id, group_id) on delete cascade
);

create index if not exists memories_group_created_idx
  on public.memories (group_id, created_at desc);
create index if not exists group_members_user_idx
  on public.group_members (user_id);
create index if not exists memory_reactions_group_idx
  on public.memory_reactions (group_id);

create or replace function public.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.group_members
    where group_id = p_group_id
      and user_id = auth.uid()
  );
$$;

create or replace function public.create_group(p_name text, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group public.groups;
  v_user_id uuid := auth.uid();
  v_name text := btrim(p_name);
  v_display_name text := btrim(p_display_name);
begin
  if v_user_id is null then
    raise exception 'Iniciá sesión para crear un grupo.';
  end if;
  if char_length(v_name) not between 1 and 50 then
    raise exception 'El nombre del grupo debe tener entre 1 y 50 caracteres.';
  end if;
  if char_length(v_display_name) not between 1 and 30 then
    raise exception 'Tu nombre debe tener entre 1 y 30 caracteres.';
  end if;

  insert into public.groups (name, invite_token)
  values (
    v_name,
    replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
  )
  returning * into v_group;

  insert into public.group_members (group_id, user_id, display_name)
  values (v_group.id, v_user_id, v_display_name);

  return jsonb_build_object(
    'id', v_group.id,
    'name', v_group.name,
    'invite_token', v_group.invite_token,
    'created_at', v_group.created_at
  );
end;
$$;

create or replace function public.join_group(p_invite_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group public.groups;
  v_user_id uuid := auth.uid();
  v_display_name text := btrim(p_display_name);
begin
  if v_user_id is null then
    raise exception 'Iniciá sesión para aceptar una invitación.';
  end if;
  if char_length(v_display_name) not between 1 and 30 then
    raise exception 'Tu nombre debe tener entre 1 y 30 caracteres.';
  end if;

  select *
    into v_group
    from public.groups
    where invite_token = p_invite_token;

  if not found then
    raise exception 'La invitación no existe o ya no está disponible.';
  end if;

  insert into public.group_members (group_id, user_id, display_name)
  values (v_group.id, v_user_id, v_display_name)
  on conflict (group_id, user_id)
  do update set display_name = excluded.display_name;

  return v_group.id;
end;
$$;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.memories enable row level security;
alter table public.memory_reactions enable row level security;

create policy "Members can read their groups"
  on public.groups for select to authenticated
  using (public.is_group_member(id));

create policy "Members can read group members"
  on public.group_members for select to authenticated
  using (public.is_group_member(group_id));

create policy "Members can read group memories"
  on public.memories for select to authenticated
  using (public.is_group_member(group_id));

create policy "Members can add memories as themselves"
  on public.memories for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and author_id = auth.uid()
  );

create policy "Members can read group reactions"
  on public.memory_reactions for select to authenticated
  using (public.is_group_member(group_id));

create policy "Members can react as themselves"
  on public.memory_reactions for insert to authenticated
  with check (
    public.is_group_member(group_id)
    and user_id = auth.uid()
  );

create policy "Members can remove their own reactions"
  on public.memory_reactions for delete to authenticated
  using (
    public.is_group_member(group_id)
    and user_id = auth.uid()
  );

grant usage on schema public to authenticated;
grant select on public.groups, public.group_members, public.memories, public.memory_reactions to authenticated;
grant insert on public.memories to authenticated;
grant insert, delete on public.memory_reactions to authenticated;
revoke all on function public.create_group(text, text) from public;
revoke all on function public.join_group(text, text) from public;
grant execute on function public.create_group(text, text) to authenticated;
grant execute on function public.join_group(text, text) to authenticated;
