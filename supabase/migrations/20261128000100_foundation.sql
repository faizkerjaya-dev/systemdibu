-- =============================================================================
-- Fasa 1 · Migrasi 01 · Asas: sambungan, jenis enum, fungsi utiliti
-- Sistem ERP Bersepadu
-- =============================================================================
create extension if not exists pgcrypto;

create schema if not exists app;          -- fungsi dalaman (tidak didedahkan melalui API)
comment on schema app is 'Fungsi dalaman ERP: konteks pengguna, kebenaran, audit, penomboran.';

-- -----------------------------------------------------------------------------
-- Jenis enum sistem (senarai yang boleh ditambah pengguna disimpan sebagai jadual)
-- -----------------------------------------------------------------------------
create type public.record_status    as enum ('ACTIVE', 'INACTIVE');
create type public.user_type        as enum ('STAFF', 'AGENT', 'DISTRIBUTOR');
create type public.scope_type       as enum ('ALL', 'DEPARTMENT', 'WAREHOUSE', 'ASSIGNED', 'OWN_ACCOUNT');
create type public.perm_action      as enum ('VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT', 'MANAGE', 'IMPORT');
create type public.employment_status as enum ('PERMANENT', 'CONTRACT', 'PROBATION', 'INTERN', 'RESIGNED');
create type public.item_type        as enum ('RAW', 'PACKAGING', 'WIP', 'FINISHED');
create type public.item_status      as enum ('ACTIVE', 'INACTIVE', 'DISCONTINUED');
create type public.uom_category     as enum ('MASS', 'VOLUME', 'COUNT', 'LENGTH');
create type public.warehouse_type   as enum ('MAIN', 'FACTORY', 'TRANSIT', 'THIRD_PARTY');
create type public.location_type    as enum ('RECEIVING', 'STORAGE', 'QUARANTINE', 'PICKING', 'DISPATCH', 'PRODUCTION', 'DAMAGED');
create type public.supplier_status  as enum ('ACTIVE', 'ON_HOLD', 'BLACKLISTED', 'INACTIVE');
create type public.customer_type    as enum ('INDIVIDUAL', 'BUSINESS');
create type public.partner_status   as enum ('PENDING', 'ACTIVE', 'ON_HOLD', 'SUSPENDED', 'INACTIVE');
create type public.channel_type     as enum ('B2B', 'B2C', 'MARKETPLACE');
create type public.reset_policy     as enum ('NEVER', 'YEARLY', 'MONTHLY');

-- -----------------------------------------------------------------------------
-- updated_at / updated_by automatik
-- -----------------------------------------------------------------------------
create or replace function app.set_updated()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

-- Menolak UPDATE/DELETE pada jadual tambah-sahaja (audit_logs, ledger kemudian)
create or replace function app.raise_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'IMMUTABLE_TABLE: % tidak boleh diubah atau dipadam', tg_table_name
    using errcode = 'P0001';
end $$;
