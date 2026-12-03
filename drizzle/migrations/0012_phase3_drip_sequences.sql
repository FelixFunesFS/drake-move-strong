CREATE TABLE IF NOT EXISTS public.message_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.message_sequences TO authenticated;
GRANT ALL ON public.message_sequences TO service_role;

ALTER TABLE public.message_sequences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage message sequences"
  ON public.message_sequences FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.sequence_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence_id uuid NOT NULL REFERENCES public.message_sequences(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  current_step integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  next_send_at timestamptz NOT NULL DEFAULT now(),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE (sequence_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sequence_enrollments TO authenticated;
GRANT ALL ON public.sequence_enrollments TO service_role;

ALTER TABLE public.sequence_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage sequence enrollments"
  ON public.sequence_enrollments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.message_sequences (slug, name, description, steps)
VALUES
  (
    'intro_welcome',
    '2-Class Intro Welcome',
    'Automated welcome and first-month $125 conversion follow-up for new intro members.',
    '[
      {"day_offset": 0, "template_key": "drip.intro_welcome_day0", "subject": "Welcome to Drake Fitness — Your 2 Free Classes"},
      {"day_offset": 3, "template_key": "drip.intro_checkin_day3", "subject": "Ready for your next class at Drake Fitness?"},
      {"day_offset": 7, "template_key": "drip.intro_offer_day7", "subject": "Unlock your first month Unlimited for $125 (50% off)"}
    ]'::jsonb
  ),
  (
    'promo_followup',
    'Promo Sign-Up Follow-Up',
    'Follow-up sequence for promotional sign-ups and reset-week leads.',
    '[
      {"day_offset": 0, "template_key": "drip.promo_welcome", "subject": "You are in — Next steps at Drake Fitness"},
      {"day_offset": 4, "template_key": "drip.promo_reminder", "subject": "Book your first session at 95 Tall Oak Ave"}
    ]'::jsonb
  )
ON CONFLICT (slug) DO NOTHING;