-- =============================================================================
-- Fasa 1 · Migrasi 03 · Data induk: unit, item/SKU, gudang, pembekal,
-- kawasan, saluran jualan, pelanggan, ejen, distributor
-- Nota reka bentuk: products / skus / raw_materials digabung dalam satu jadual
-- items (item_type). Kos standard TIDAK disimpan di sini; ia disimpan dalam
-- jadual kos berasingan (Fasa 5) supaya ejen/distributor tidak boleh melihatnya.
-- =============================================================================

create table public.units_of_measure (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id),
  code        text not null check (code ~ '^[A-Z0-9_]{1,12}$'),
  name        text not null,
  category    public.uom_category not null,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  unique (company_id, code)
);

create table public.item_categories (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id),
  parent_id   uuid references public.item_categories(id),
  name        text not null,
  item_type   public.item_type not null,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  unique (company_id, item_type, name)
);

create table public.items (
  id                         uuid primary key default gen_random_uuid(),
  company_id                 uuid not null references public.companies(id),
  item_code                  text not null check (item_code ~ '^[A-Z0-9][A-Z0-9._-]{1,39}$'),
  barcode                    text,
  name                       text not null check (length(trim(name)) > 0),
  item_type                  public.item_type not null,
  category_id                uuid references public.item_categories(id),
  base_uom_id                uuid not null references public.units_of_measure(id),
  description                text,
  is_lot_tracked             boolean not null default true,
  is_expiry_tracked          boolean not null default false,
  shelf_life_days            int check (shelf_life_days is null or shelf_life_days > 0),
  min_sell_shelf_life_days   int check (min_sell_shelf_life_days is null or min_sell_shelf_life_days >= 0),
  storage_condition          text,
  min_stock                  numeric(18,4) not null default 0 check (min_stock >= 0),
  max_stock                  numeric(18,4) check (max_stock is null or max_stock >= 0),
  reorder_level              numeric(18,4) not null default 0 check (reorder_level >= 0),
  reorder_qty                numeric(18,4) not null default 0 check (reorder_qty >= 0),
  status                     public.item_status not null default 'ACTIVE',
  deleted_at                 timestamptz,
  created_at                 timestamptz not null default now(),
  created_by                 uuid,
  updated_at                 timestamptz not null default now(),
  updated_by                 uuid,
  unique (company_id, item_code),
  -- Peraturan: barang siap mesti dijejak lot & luput; luput perlukan shelf life
  constraint items_finished_tracked check (item_type <> 'FINISHED' or (is_lot_tracked and is_expiry_tracked)),
  constraint items_expiry_needs_shelf_life check (not is_expiry_tracked or shelf_life_days is not null),
  constraint items_minmax check (max_stock is null or max_stock >= min_stock)
);
create unique index items_barcode_uq on public.items (company_id, barcode) where barcode is not null and deleted_at is null;
create index items_type_status_idx on public.items (company_id, item_type, status);
create index items_name_trgm_idx on public.items (company_id, lower(name));

create table public.uom_conversions (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies(id),
  from_uom_id   uuid not null references public.units_of_measure(id),
  to_uom_id     uuid not null references public.units_of_measure(id),
  item_id       uuid references public.items(id),
  factor        numeric(18,8) not null check (factor > 0),
  created_at    timestamptz not null default now(),
  created_by    uuid,
  updated_at    timestamptz not null default now(),
  updated_by    uuid,
  check (from_uom_id <> to_uom_id)
);
create unique index uom_conversions_uq on public.uom_conversions
  (company_id, from_uom_id, to_uom_id, coalesce(item_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- ---------------------------------------------------------------- gudang
create table public.warehouses (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id),
  code        text not null check (code ~ '^[A-Z0-9_-]{1,20}$'),
  name        text not null,
  type        public.warehouse_type not null default 'MAIN',
  address     jsonb not null default '{}'::jsonb,
  status      public.record_status not null default 'ACTIVE',
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  unique (company_id, code)
);

create table public.warehouse_locations (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies(id),
  warehouse_id   uuid not null references public.warehouses(id),
  code           text not null check (code ~ '^[A-Z0-9_-]{1,30}$'),
  zone           text,
  location_type  public.location_type not null default 'STORAGE',
  is_active      boolean not null default true,
  deleted_at     timestamptz,
  created_at     timestamptz not null default now(),
  created_by     uuid,
  updated_at     timestamptz not null default now(),
  updated_by     uuid,
  unique (warehouse_id, code)
);

-- ---------------------------------------------------------------- pembekal
create table public.suppliers (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies(id),
  supplier_code       text not null check (supplier_code ~ '^[A-Z0-9_-]{1,20}$'),
  name                text not null,
  contact_person      text,
  phone               text,
  email               text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address             jsonb not null default '{}'::jsonb,
  payment_terms_days  int not null default 30 check (payment_terms_days between 0 and 365),
  lead_time_days      int not null default 7 check (lead_time_days between 0 and 365),
  currency            char(3) not null default 'MYR',
  status              public.supplier_status not null default 'ACTIVE',
  deleted_at          timestamptz,
  created_at          timestamptz not null default now(),
  created_by          uuid,
  updated_at          timestamptz not null default now(),
  updated_by          uuid,
  unique (company_id, supplier_code)
);

create table public.supplier_items (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null references public.companies(id),
  supplier_id         uuid not null references public.suppliers(id),
  item_id             uuid not null references public.items(id),
  supplier_item_code  text,
  moq                 numeric(18,4) check (moq is null or moq > 0),
  lead_time_days      int check (lead_time_days is null or lead_time_days >= 0),
  is_preferred        boolean not null default false,
  created_at          timestamptz not null default now(),
  created_by          uuid,
  updated_at          timestamptz not null default now(),
  updated_by          uuid,
  unique (supplier_id, item_id)
);
create unique index supplier_items_one_preferred on public.supplier_items (item_id) where is_preferred;

-- ---------------------------------------------------------------- jualan: kawasan, saluran, rakan niaga
create table public.regions (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies(id),
  name        text not null,
  state       text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid,
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  unique (company_id, name)
);

create table public.sales_channels (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references public.companies(id),
  code                 text not null check (code ~ '^[A-Z0-9_]{1,30}$'),
  name                 text not null,
  channel_type         public.channel_type not null,
  min_shelf_life_days  int not null default 0 check (min_shelf_life_days >= 0),
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  created_by           uuid,
  updated_at           timestamptz not null default now(),
  updated_by           uuid,
  unique (company_id, code)
);

create table public.customers (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.companies(id),
  customer_no       text not null,
  name              text not null,
  customer_type     public.customer_type not null default 'INDIVIDUAL',
  phone             text,
  email             text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  billing_address   jsonb not null default '{}'::jsonb,
  shipping_address  jsonb not null default '{}'::jsonb,
  region_id         uuid references public.regions(id),
  tax_no            text,
  status            public.partner_status not null default 'ACTIVE',
  deleted_at        timestamptz,
  created_at        timestamptz not null default now(),
  created_by        uuid,
  updated_at        timestamptz not null default now(),
  updated_by        uuid,
  unique (company_id, customer_no)
);

create table public.agents (
  id                     uuid primary key default gen_random_uuid(),
  company_id             uuid not null references public.companies(id),
  agent_code             text not null check (agent_code ~ '^[A-Z0-9_-]{1,20}$'),
  name                   text not null,
  phone                  text,
  email                  text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  address                jsonb not null default '{}'::jsonb,
  region_id              uuid references public.regions(id),
  sales_pic_employee_id  uuid references public.employees(id),
  agent_type             text,
  pricing_tier           text,
  credit_limit           numeric(18,2) not null default 0 check (credit_limit >= 0),
  payment_terms_days     int not null default 0 check (payment_terms_days between 0 and 365),
  registration_date      date not null default current_date,
  status                 public.partner_status not null default 'PENDING',
  deleted_at             timestamptz,
  created_at             timestamptz not null default now(),
  created_by             uuid,
  updated_at             timestamptz not null default now(),
  updated_by             uuid,
  unique (company_id, agent_code)
);
create index agents_pic_idx on public.agents (sales_pic_employee_id);

create table public.distributors (
  id                     uuid primary key default gen_random_uuid(),
  company_id             uuid not null references public.companies(id),
  distributor_code       text not null check (distributor_code ~ '^[A-Z0-9_-]{1,20}$'),
  company_name           text not null,
  contact_person         text,
  phone                  text,
  email                  text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  region_id              uuid references public.regions(id),
  territory              text,
  credit_limit           numeric(18,2) not null default 0 check (credit_limit >= 0),
  payment_terms_days     int not null default 30 check (payment_terms_days between 0 and 365),
  sales_pic_employee_id  uuid references public.employees(id),
  status                 public.partner_status not null default 'ACTIVE',
  deleted_at             timestamptz,
  created_at             timestamptz not null default now(),
  created_by             uuid,
  updated_at             timestamptz not null default now(),
  updated_by             uuid,
  unique (company_id, distributor_code)
);
create index distributors_pic_idx on public.distributors (sales_pic_employee_id);

alter table public.users
  add constraint users_agent_fk foreign key (agent_id) references public.agents(id),
  add constraint users_distributor_fk foreign key (distributor_id) references public.distributors(id);
