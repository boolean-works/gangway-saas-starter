/** Applied on first use with CREATE ... IF NOT EXISTS, so a fresh database just works. */
export const SCHEMA = /* sql */ `
create table if not exists gw_users (
  id text primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  email_verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists gw_sessions (
  token_hash text primary key,
  user_id text not null references gw_users(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists gw_sessions_user on gw_sessions(user_id);

create table if not exists gw_tokens (
  hash text primary key,
  kind text not null check (kind in ('verify', 'reset')),
  user_id text not null references gw_users(id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists gw_orgs (
  id text primary key,
  name text not null,
  plan text not null default 'free',
  subscription jsonb,
  stripe_customer_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists gw_memberships (
  org_id text not null references gw_orgs(id) on delete cascade,
  user_id text not null references gw_users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table if not exists gw_invites (
  id text primary key,
  org_id text not null references gw_orgs(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'member')),
  invited_by text not null,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  unique (org_id, email)
);

create table if not exists gw_projects (
  id text primary key,
  org_id text not null references gw_orgs(id) on delete cascade,
  name text not null,
  created_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists gw_projects_org on gw_projects(org_id, created_at desc);

create table if not exists gw_activity (
  id text primary key,
  org_id text not null references gw_orgs(id) on delete cascade,
  actor text not null,
  action text not null,
  detail text not null,
  at timestamptz not null default now()
);
create index if not exists gw_activity_org on gw_activity(org_id, at desc);

create table if not exists gw_outbox (
  id text primary key,
  recipient text not null,
  subject text not null,
  body text not null,
  link text,
  at timestamptz not null default now()
);

create table if not exists gw_webhook_events (
  id text primary key,
  received_at timestamptz not null default now()
);
`
