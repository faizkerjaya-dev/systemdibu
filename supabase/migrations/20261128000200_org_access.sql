-- =============================================================================
-- Fasa 1 · Migrasi 02 · Organisasi & akses
-- =============================================================================

create table public.companies (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  name             text not null,
  registration_no  text,
  sst_no           text,
  tin              text,
  address          jsonb not null default '{}'::jsonb,
  base_currency    char(3) not null default 'MYR',
  timezone         text not null default 'Asia/Kuala_Lumpur',
  status           public.record_status not null default 'ACTIVE',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  updated_by       uuid
);

-- Pengguna aplikasi; id = auth.users.id (Supabase Auth)
create table public.users (
  id              uuid primary key references auth.users(id) on delete restrict,
  company_id      uuid not null references public.companies(id),
  user_type       public.user_type not null default 'STAFF',
  employee_id     uuid,          -- FK ditambah selepas employees wujud
  agent_id        uuid,          -- FK ditambah dalam migrasi data induk
  distributor_id  uuid,
  email           text not null,
  display_name    text not null,
  locale          text not null default 'ms' check (locale in ('ms', 'en')),
  is_active       boolean not null default true,
  last_login_at   timestamptz,
  created_at      timestamptz not null default now(),
  created_by      uuid,
  updated_at      timestamptz not null default now(),
  updated_by      uuid,
  constraint users_link_matches_type check (
    (user_type = 'STAFF'       and agent_id is null and distributor_id is null) or
    (user_type = 'AGENT'       and agent_id is not null and distributor_id is null and employee_id is null) or
    (user_type = 'DISTRIBUTOR' and distributor_id is not null and agent_id is null and employee_id is null)
  )
);
create unique index users_company_email_uq on public.users (company_id, lower(email));

-- ---------------------------------------------------------------- struktur organisasi
create table public.departments (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id),
  code               text not null,
  name               text not null,
  parent_id          uuid references public.departments(id),
  head_employee_id   uuid,
  is_production      boolean not null default false,
  sort_order         int not null default 0,
  status             public.record_status not null default 'ACTIVE',
  deleted_at         timestamptz,
  created_at         timestamptz not null default now(),
  created_by         uuid,
  updated_at         timestamptz not null default now(),
  updated_by         uuid,
  unique (company_id, code)
);

create table public.positions (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  department_id  uuid references public.departments(id),
  name           text not null,
  level          smallint not null default 1 check (level between 1 and 9),
  deleted_at     timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid,
  updated_at     timestamptz not null default now(),
  updated_by     uuid,
  unique (company_id, department_id, name)
);

create table public.shifts (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  name           text not null,
  start_time     time not null,
  end_time       time not null,
  break_minutes  int not null default 0 check (break_minutes >= 0),
  deleted_at     timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid,
  updated_at     timestamptz not null default now(),
  updated_by     uuid,
  unique (company_id, name)
);

create table public.workstations (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  department_id  uuid not null references public.departments(id),
  code           text not null,
  name           text not null,
  deleted_at     timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid,
  updated_at     timestamptz not null default now(),
  updated_by     uuid,
  unique (department_id, code)
);

create table public.employees (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null references public.companies(id),
  employee_no        text not null,
  full_name          text not null,
  department_id      uuid references public.departments(id),
  position_id        uuid references public.positions(id),
  supervisor_id      uuid references public.employees(id),
  shift_id           uuid references public.shifts(id),
  workstation_id     uuid references public.workstations(id),
  employment_status  public.employment_status not null default 'PERMANENT',
  join_date          date,
  exit_date          date,
  phone              text,
  email              text,
  status             public.record_status not null default 'ACTIVE',
  deleted_at         timestamptz,
  created_at         timestamptz not null default now(),
  created_by         uuid,
  updated_at         timestamptz not null default now(),
  updated_by         uuid,
  unique (company_id, employee_no),
  check (exit_date is null or join_date is null or exit_date >= join_date),
  check (supervisor_id is null or supervisor_id <> id)
);
create index employees_department_idx on public.employees (department_id);

alter table public.departments
  add constraint departments_head_fk foreign key (head_employee_id) references public.employees(id);
alter table public.users
  add constraint users_employee_fk foreign key (employee_id) references public.employees(id);

-- ---------------------------------------------------------------- RBAC
create table public.roles (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  name         text not null,
  description  text,
  is_system    boolean not null default false,  -- peranan teras tidak boleh dipadam
  created_at   timestamptz not null default now(),
  created_by   uuid,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);

create table public.permissions (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[a-z_]+\.[a-z_]+$'),
  module       text not null,
  action       public.perm_action not null,
  description  text
);

create table public.role_permissions (
  role_id        uuid not null references public.roles(id) on delete cascade,
  permission_id  uuid not null references public.permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table public.user_roles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users(id) on delete cascade,
  role_id     uuid not null references public.roles(id),
  scope_type  public.scope_type not null default 'ALL',
  scope_id    uuid,              -- jabatan / gudang bila skop memerlukannya
  valid_from  date not null default current_date,
  valid_to    date,
  created_at  timestamptz not null default now(),
  created_by  uuid,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  check (valid_to is null or valid_to >= valid_from),
  check ((scope_type in ('DEPARTMENT', 'WAREHOUSE')) = (scope_id is not null))
);
create unique index user_roles_uq on public.user_roles (user_id, role_id, scope_type, coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ---------------------------------------------------------------- audit, tetapan, penomboran, lampiran
create table public.audit_logs (
  id           bigserial primary key,
  company_id   uuid,
  occurred_at  timestamptz not null default now(),
  user_id      uuid,
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  before       jsonb,
  after        jsonb,
  reason       text,
  ip_address   inet,
  user_agent   text
);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id, occurred_at desc);
create index audit_logs_company_time_idx on public.audit_logs (company_id, occurred_at desc);
create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function app.raise_immutable();

create table public.system_settings (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies(id),
  key          text not null check (key ~ '^[a-z_]+(\.[a-z_]+)*$'),
  value        jsonb not null,
  description  text,
  created_at   timestamptz not null default now(),
  created_by   uuid,
  updated_at   timestamptz not null default now(),
  updated_by   uuid,
  unique (company_id, key)
);

create table public.number_sequences (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id),
  doc_type      text not null,
  pattern       text not null check (pattern like '%{SEQ:%}%'),
  next_value    bigint not null default 1 check (next_value > 0),
  reset_policy  public.reset_policy not null default 'NEVER',
  period_key    text,                      -- tempoh semasa untuk set semula (cth. 2026 atau 202611)
  created_at    timestamptz not null default now(),
  created_by    uuid,
  updated_at    timestamptz not null default now(),
  updated_by    uuid,
  unique (company_id, doc_type)
);

create table public.attachments (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies(id),
  entity_type  text not null,
  entity_id    uuid not null,
  file_path    text not null,
  mime_type    text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes   int not null check (size_bytes > 0 and size_bytes <= 10485760),
  caption      text,
  deleted_at   timestamptz,
  created_at   timestamptz not null default now(),
  created_by   uuid,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);
create index attachments_entity_idx on public.attachments (entity_type, entity_id);
