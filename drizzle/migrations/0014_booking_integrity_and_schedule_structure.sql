-- ===== Booking integrity =====
DROP POLICY IF EXISTS "Users can create bookings" ON public.bookings;
DROP POLICY IF EXISTS "Users can update own bookings" ON public.bookings;
DROP POLICY IF EXISTS "Users can manage own waitlist entries" ON public.waitlist;
CREATE POLICY "Members can leave own waitlist" ON public.waitlist FOR DELETE TO authenticated USING (auth.uid() = user_id);

ALTER TABLE public.bookings DROP CONSTRAINT IF EXISTS bookings_user_id_schedule_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_per_class ON public.bookings (user_id, schedule_id) WHERE status <> 'cancelled';

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS environment text CHECK (environment IN ('sandbox','live')),
  ADD COLUMN IF NOT EXISTS checkin_method text CHECK (checkin_method IN ('coach','self','kiosk','admin')),
  ADD COLUMN IF NOT EXISTS attendance_marked_by uuid,
  ADD COLUMN IF NOT EXISTS attendance_marked_at timestamptz;
ALTER TABLE public.waitlist
  ADD COLUMN IF NOT EXISTS environment text CHECK (environment IN ('sandbox','live'));

CREATE INDEX IF NOT EXISTS idx_bookings_user_status ON public.bookings (user_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_schedule_status ON public.bookings (schedule_id, status);
CREATE INDEX IF NOT EXISTS idx_waitlist_schedule_position ON public.waitlist (schedule_id, position);

-- ===== Least privilege for API roles =====
REVOKE ALL ON public.bookings, public.waitlist, public.memberships, public.user_roles, public.profiles,
  public.sequence_enrollments, public.message_sequences, public.leads, public.communication_preferences,
  public.domain_events, public.message_deliveries FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.class_schedules, public.classes, public.class_types,
  public.membership_plans, public.app_settings FROM anon;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE INSERT, UPDATE ON public.waitlist FROM authenticated;

-- ===== Settings =====
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS public_schedule_source text NOT NULL DEFAULT 'punchpass' CHECK (public_schedule_source IN ('punchpass','native')),
  ADD COLUMN IF NOT EXISTS dunning_grace_days integer NOT NULL DEFAULT 7 CHECK (dunning_grace_days BETWEEN 0 AND 30),
  ADD COLUMN IF NOT EXISTS session_generation_weeks integer NOT NULL DEFAULT 6 CHECK (session_generation_weeks BETWEEN 4 AND 8),
  ADD COLUMN IF NOT EXISTS self_checkin_opens_minutes integer NOT NULL DEFAULT 30 CHECK (self_checkin_opens_minutes BETWEEN 5 AND 120),
  ADD COLUMN IF NOT EXISTS marketing_daily_cap integer NOT NULL DEFAULT 1 CHECK (marketing_daily_cap BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS pilot_mode boolean NOT NULL DEFAULT false;

CREATE TABLE public.ops_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  owner_digest_email text NOT NULL DEFAULT 'ddrake311@gmail.com',
  alert_email text NOT NULL DEFAULT 'envision@mkqconsulting.com',
  weekly_digest_enabled boolean NOT NULL DEFAULT true,
  checkin_code text NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', ''),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT, UPDATE ON public.ops_settings TO authenticated;
GRANT ALL ON public.ops_settings TO service_role;
ALTER TABLE public.ops_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read operations settings" ON public.ops_settings FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update operations settings" ON public.ops_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.ops_settings (id) VALUES (1);
CREATE TRIGGER update_ops_settings_updated_at BEFORE UPDATE ON public.ops_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.pilot_members (
  email text PRIMARY KEY CHECK (email = lower(btrim(email)) AND email <> ''),
  note text,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.pilot_members TO authenticated;
GRANT ALL ON public.pilot_members TO service_role;
ALTER TABLE public.pilot_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage pilot members" ON public.pilot_members FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ===== Memberships =====
ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS past_due_since timestamptz,
  ADD COLUMN IF NOT EXISTS paused_until timestamptz,
  ADD COLUMN IF NOT EXISTS pause_reason text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
CREATE INDEX IF NOT EXISTS idx_memberships_user_env ON public.memberships (user_id, environment, created_at DESC);

-- ===== Recurring class templates =====
CREATE TABLE public.class_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id),
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time time NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 15 AND 240),
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 100),
  coach_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  instructor_name text,
  month_week smallint CHECK (month_week BETWEEN 1 AND 5),
  starts_on date NOT NULL DEFAULT current_date,
  ends_on date,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_class_templates_class ON public.class_templates (class_id);
CREATE INDEX idx_class_templates_coach ON public.class_templates (coach_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_templates TO authenticated;
GRANT ALL ON public.class_templates TO service_role;
ALTER TABLE public.class_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage class templates" ON public.class_templates FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Coaches can view class templates" ON public.class_templates FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'coach'));
CREATE TRIGGER update_class_templates_updated_at BEFORE UPDATE ON public.class_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.class_schedules
  ADD COLUMN IF NOT EXISTS template_id uuid REFERENCES public.class_templates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS zoom_link text,
  ADD COLUMN IF NOT EXISTS original_instructor_name text;
CREATE UNIQUE INDEX IF NOT EXISTS class_schedules_template_start ON public.class_schedules (template_id, start_time) WHERE template_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_class_schedules_coach_start ON public.class_schedules (coach_id, start_time);
CREATE INDEX IF NOT EXISTS idx_class_schedules_class ON public.class_schedules (class_id);

-- ===== Instructor name -> coach account =====
CREATE TABLE public.instructor_assignments (
  instructor_key text PRIMARY KEY CHECK (instructor_key = lower(btrim(instructor_key)) AND instructor_key <> ''),
  instructor_name text NOT NULL,
  coach_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_instructor_assignments_coach ON public.instructor_assignments (coach_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.instructor_assignments TO authenticated;
GRANT ALL ON public.instructor_assignments TO service_role;
ALTER TABLE public.instructor_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage instructor assignments" ON public.instructor_assignments FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Coaches can view instructor assignments" ON public.instructor_assignments FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'coach'));

-- ===== Class packs =====
CREATE TABLE public.credit_products (
  product_key text PRIMARY KEY CHECK (product_key ~ '^[a-z0-9_]+$'),
  name text NOT NULL,
  description text,
  credits integer NOT NULL CHECK (credits > 0),
  valid_days integer NOT NULL CHECK (valid_days > 0),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.credit_products TO anon;
GRANT SELECT, INSERT, UPDATE ON public.credit_products TO authenticated;
GRANT ALL ON public.credit_products TO service_role;
ALTER TABLE public.credit_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view active class packs" ON public.credit_products FOR SELECT TO anon, authenticated USING (is_active = true);
CREATE POLICY "Admins can view all class packs" ON public.credit_products FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can add class packs" ON public.credit_products FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update class packs" ON public.credit_products FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER update_credit_products_updated_at BEFORE UPDATE ON public.credit_products FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
INSERT INTO public.credit_products (product_key, name, description, credits, valid_days, price_cents, is_active, sort_order) VALUES
  ('drake_drop_in', 'Drop-In Class', 'One class · use within 30 days', 1, 30, 4000, true, 1),
  ('drake_pack_5', '5-Class Pack', 'Five classes · valid 6 months', 5, 183, 0, false, 2),
  ('drake_flex_pack_10', '10-Class Flex Pack', 'Ten classes · valid 6 months', 10, 183, 35000, true, 3);

CREATE TABLE public.credit_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  product_key text NOT NULL REFERENCES public.credit_products(product_key),
  credits_total integer NOT NULL CHECK (credits_total > 0),
  expires_at timestamptz NOT NULL,
  source_reference text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_credit_packs_user_env ON public.credit_packs (user_id, environment, expires_at);
CREATE INDEX idx_credit_packs_product ON public.credit_packs (product_key);
GRANT SELECT ON public.credit_packs TO authenticated;
GRANT ALL ON public.credit_packs TO service_role;
ALTER TABLE public.credit_packs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can read own class packs" ON public.credit_packs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins can read all class packs" ON public.credit_packs FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.credit_ledger ADD COLUMN IF NOT EXISTS pack_id uuid REFERENCES public.credit_packs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_credit_ledger_pack ON public.credit_ledger (pack_id) WHERE pack_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_credit_ledger_reference ON public.credit_ledger (reference_id);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_membership ON public.credit_ledger (membership_id);

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS receipt_url text,
  ADD COLUMN IF NOT EXISTS refunded_amount integer NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0);