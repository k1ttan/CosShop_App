-- ==============================================================================
-- MIGRATION 001: CORE SCHEMA (Extensions, Enums, Profiles, Costumes, Bookings)
-- Consolidated & cleaned from legacy migrations 001, 004, 006, 008, 009, 010, 011, 013, 016
-- ==============================================================================

-- 1. Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Enums (Idempotent)
DO $$ BEGIN
  CREATE TYPE kyc_status AS ENUM ('unsubmitted', 'pending', 'verified', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE costume_status AS ENUM ('available', 'rented', 'cleaning', 'broken', 'hidden');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE booking_status AS ENUM (
    'pending', 'confirmed', 'shipping', 'renting',
    'returned', 'inspecting', 'deposit_refunded', 'deposit_withheld',
    'cancelled', 'overdue'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('unpaid', 'deposit_paid', 'fully_paid', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE shipping_method AS ENUM ('self_pickup', 'shop_delivery', 'third_party_courier');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE cancelled_by AS ENUM ('user', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE refund_status AS ENUM ('not_applicable', 'pending_refund', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Table: public.profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  default_address TEXT,
  avatar_url TEXT,
  cccd_image_url TEXT,
  kyc_status kyc_status NOT NULL DEFAULT 'unsubmitted',
  kyc_rejection_reason TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Table: public.costumes
CREATE TABLE IF NOT EXISTS public.costumes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  series TEXT NOT NULL,
  character TEXT NOT NULL,
  brand TEXT,
  description TEXT,
  status costume_status NOT NULL DEFAULT 'available',
  rent_price_per_day NUMERIC(12, 0) NOT NULL CHECK (rent_price_per_day > 0),
  rent_price_fes NUMERIC(12, 0) NOT NULL DEFAULT 210000 CHECK (rent_price_fes > 0),
  deposit_price NUMERIC(12, 0) NOT NULL CHECK (deposit_price > 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  buffer_days INTEGER NOT NULL DEFAULT 3 CHECK (buffer_days >= 0),
  late_fee_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.5 CHECK (late_fee_multiplier >= 1),
  weight_kg DOUBLE PRECISION CHECK (weight_kg IS NULL OR weight_kg > 0),
  image_urls TEXT[] NOT NULL DEFAULT '{}',
  tags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Table: public.bookings
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  guest_name TEXT,
  guest_phone TEXT,
  costume_id UUID NOT NULL REFERENCES public.costumes(id) ON DELETE RESTRICT,
  rental_type TEXT NOT NULL DEFAULT 'fes' CHECK (rental_type IN ('test', 'fes')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status booking_status NOT NULL DEFAULT 'pending',
  total_rent_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (total_rent_fee >= 0),
  deposit_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (deposit_fee >= 0),
  shipping_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (shipping_fee >= 0),
  late_fee NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (late_fee >= 0),
  total_amount NUMERIC(12, 0) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  payment_status payment_status NOT NULL DEFAULT 'unpaid',
  shipping_method shipping_method NOT NULL,
  shipping_address TEXT,
  cancelled_by cancelled_by,
  refund_status refund_status,
  carrier_name TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  shipped_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  received_images TEXT[] NOT NULL DEFAULT '{}',
  received_note TEXT,
  condition_on_return TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT end_on_or_after_start CHECK (end_date >= start_date),
  CONSTRAINT booking_customer_identity CHECK (
    user_id IS NOT NULL OR (guest_name IS NOT NULL AND guest_phone IS NOT NULL)
  )
);

-- 6. Clean Performance Indexes (No duplicates)
CREATE INDEX IF NOT EXISTS idx_costumes_series
  ON public.costumes (series);

CREATE INDEX IF NOT EXISTS idx_costumes_status
  ON public.costumes (status);

CREATE INDEX IF NOT EXISTS idx_bookings_costume_schedule
  ON public.bookings (costume_id, start_date, end_date, status);

CREATE INDEX IF NOT EXISTS idx_bookings_user_created
  ON public.bookings (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bookings_status
  ON public.bookings (status);

CREATE INDEX IF NOT EXISTS idx_bookings_is_archived
  ON public.bookings (is_archived, status);
