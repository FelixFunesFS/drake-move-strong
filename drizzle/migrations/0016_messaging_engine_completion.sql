-- ===== Preferences =====
ALTER TABLE public.communication_preferences
  ADD COLUMN IF NOT EXISTS email_marketing boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS communication_preferences_unsubscribe_token_key ON public.communication_preferences (unsubscribe_token);
INSERT INTO public.communication_preferences (user_id) SELECT id FROM public.profiles ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_default_communication_preferences()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  BEGIN
    INSERT INTO public.communication_preferences (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'communication preferences not created for %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_profile_communication_preferences ON public.profiles;
CREATE TRIGGER trg_profile_communication_preferences AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.create_default_communication_preferences();

-- ===== Templates =====
CREATE TABLE public.message_templates (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9_.]+$'),
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('essential','reminder','marketing')),
  subject text NOT NULL CHECK (length(subject) BETWEEN 3 AND 200),
  heading text NOT NULL CHECK (length(heading) BETWEEN 2 AND 120),
  body text NOT NULL CHECK (length(body) BETWEEN 10 AND 4000),
  cta_label text,
  cta_path text,
  sms_body text CHECK (sms_body IS NULL OR length(sms_body) <= 300),
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT, UPDATE ON public.message_templates TO authenticated;
GRANT ALL ON public.message_templates TO service_role;
ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read message templates" ON public.message_templates FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can edit message templates" ON public.message_templates FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER update_message_templates_updated_at BEFORE UPDATE ON public.message_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.message_templates (key, name, category, subject, heading, body, cta_label, cta_path, sms_body) VALUES
('booking.confirmed','Booking confirmed','essential',$t$You're booked: {{class_name}}, {{class_day}} at {{class_time}}$t$,$t$You're booked$t$,$t$Hi {{first_name}},

Your spot is saved for {{class_name}} on {{class_day}} at {{class_time}} ET with {{instructor}}.

{{class_location}}

A calendar invite is attached. Plans changed? Cancel any time before class starts and your credit comes straight back.$t$,'View my bookings','/member/bookings',NULL),
('booking.cancelled','Booking cancelled','essential',$t$Booking cancelled: {{class_name}}, {{class_day}}$t$,'Booking cancelled',$t$Hi {{first_name}},

Your reservation for {{class_name}} on {{class_day}} at {{class_time}} ET is cancelled. {{refund_line}}

Ready to pick another time? It takes one tap.$t$,'Book another class','/member/bookings',NULL),
('waitlist.promoted','Moved off the waitlist','essential',$t$You're in! A spot opened for {{class_name}}$t$,$t$You're in$t$,$t$Hi {{first_name}},

Good news: a spot opened and you are now booked for {{class_name}} on {{class_day}} at {{class_time}} ET.

{{class_location}}

Can't make it after all? Cancel before class starts so the next person gets the spot.$t$,'View my bookings','/member/bookings',$t$Drake Fitness: You're in! A spot opened for {{class_name}} {{class_day}} at {{class_time}}. Can't make it? Cancel at drake.fitness/member/bookings$t$),
('class.cancelled','Class cancelled by studio','essential',$t$Class cancelled: {{class_name}}, {{class_day}} at {{class_time}}$t$,'Class cancelled',$t$Hi {{first_name}},

We had to cancel {{class_name}} on {{class_day}} at {{class_time}} ET. {{reason}}

{{refund_line}} We are sorry for the change and would love to see you at another class this week.$t$,'Find another class','/member/bookings',$t$Drake Fitness: {{class_name}} on {{class_day}} at {{class_time}} is cancelled. Any credit was returned. Rebook: drake.fitness/member/bookings$t$),
('class.changed','Class time changed','essential',$t$New time for {{class_name}}: {{class_day}} at {{class_time}}$t$,'Your class time changed',$t$Hi {{first_name}},

{{class_name}} has moved from {{old_time}} to {{class_day}} at {{class_time}} ET. Your spot is still saved.

If the new time does not work, cancel before class starts and your credit comes straight back.$t$,'View my bookings','/member/bookings',$t$Drake Fitness: {{class_name}} moved to {{class_day}} at {{class_time}}. Details: drake.fitness/member/bookings$t$),
('payment.receipt','Payment receipt','essential',$t$Your Drake Fitness receipt: {{amount_paid}}$t$,'Thank you',$t$Hi {{first_name}},

We received your payment of {{amount_paid}}{{plan_line}}. Your receipt and full billing history are always in the member app.$t$,'View receipt','/member/billing',NULL),
('billing.failed_day0','Failed payment, day 0','essential','Action needed: update your card','Your payment did not go through',$t$Hi {{first_name}},

We could not process your Drake Fitness membership payment{{amount_line}}. This is usually an expired card or a bank hold, and it takes a minute to fix.

Update your card and we will retry automatically. You can keep booking classes for the next 7 days.$t$,'Update my card','/member/billing',$t$Drake Fitness: your membership payment didn't go through. Update your card: drake.fitness/member/billing$t$),
('billing.failed_day3','Failed payment, day 3','essential','Reminder: your membership payment is still open','Payment still needed',$t$Hi {{first_name}},

Your membership payment{{amount_line}} is still open. Please update your card so your classes continue without interruption.

If something else is going on, reply to this email and we will sort it out together.$t$,'Update my card','/member/billing',NULL),
('billing.failed_day7','Failed payment, day 7','essential','Final notice: booking pauses until your payment is updated','Final notice',$t$Hi {{first_name}},

We still have not been able to collect your membership payment{{amount_line}}. Starting now, new class bookings are paused until the balance is paid.

As soon as your card is updated, booking opens again automatically.$t$,'Pay now','/member/billing',NULL),
('balance.due','Outstanding balance','essential',$t$You have a balance of {{amount_due}} at Drake Fitness$t$,'Balance due',$t$Hi {{first_name}},

There is an open balance of {{amount_due}} on your Drake Fitness account. You can pay it securely online in under a minute.

Questions about this charge? Reply to this email.$t$,'Pay my balance','pay',NULL),
('billing.card_expiring','Card expiring before renewal','essential','Your card expires before your next renewal','Card expiring soon',$t$Hi {{first_name}},

Your {{plan_name}} membership renews on {{renewal_date}}, but the card on file expires before then. Update it now to avoid an interruption.$t$,'Update my card','/member/billing',NULL),
('membership.cancelled','Cancellation and exit survey','essential','Your Drake Fitness membership has ended','We are sorry to see you go',$t$Hi {{first_name}},

Your {{plan_name}} membership has ended. Thank you for training with us.

Would you tell us why you left? Just reply to this email with a line or two. It goes straight to David and helps us coach better.

You are welcome back any time.$t$,'See membership options','/member/billing',NULL),
('class.reminder_24h','Class reminder, 24 hours','reminder',$t$Tomorrow: {{class_name}} at {{class_time}}$t$,'See you tomorrow',$t$Hi {{first_name}},

A quick reminder that you are booked for {{class_name}} tomorrow, {{class_day}}, at {{class_time}} ET with {{instructor}}.

{{class_location}}

Need to change plans? Cancel before class starts and your credit comes back.$t$,'View my bookings','/member/bookings',$t$Drake Fitness: reminder, {{class_name}} tomorrow at {{class_time}}. Need to change? drake.fitness/member/bookings$t$),
('class.reminder_2h','Class reminder, 2 hours','reminder',$t$Starting soon: {{class_name}} at {{class_time}}$t$,'See you soon',$t$Hi {{first_name}},

{{class_name}} starts at {{class_time}} ET today.

{{class_location}}

Bring water and come ready to move.$t$,'View my bookings','/member/bookings',$t$Drake Fitness: {{class_name}} starts at {{class_time}} today. See you soon!$t$),
('billing.renewal_notice','Renewal notice, 3 days','reminder',$t$Your {{plan_name}} membership renews {{renewal_date}}$t$,'Renewal coming up',$t$Hi {{first_name}},

Your {{plan_name}} membership renews on {{renewal_date}} for {{price}}. Nothing to do if you are all set.

To update your card or make a change, open Billing in the member app.$t$,'Manage membership','/member/billing',NULL),
('credits.low','Credits running low','reminder',$t$You have {{credits}} class credit(s) left$t$,'Credits running low',$t$Hi {{first_name}},

You have {{credits}} class credit(s) left on your account. Unlimited members never have to count: Longevity Unlimited is $250 every 4 weeks.

A 10-class pack ($350, valid 6 months) is another easy way to top up.$t$,'See options','/member/billing',NULL),
('pack.expiring','Class pack expiring','reminder',$t$Your class pack expires {{expires_on}}$t$,'Use your classes',$t$Hi {{first_name}},

You still have {{credits}} class(es) on your pack, and it expires on {{expires_on}}. Book now so they do not go to waste.$t$,'Book a class','/member/bookings',NULL),
('welcome.day0','Welcome, day 0','marketing','Welcome to Drake Fitness','Welcome to Drake Fitness',$t$Hi {{first_name}},

Welcome! Drake Fitness is small-group kettlebell strength and mobility coaching at 95 Tall Oak Ave, Suite 102, in Charleston, and live on Zoom.

Start with the 2-Class Intro Experience: 2 free classes over 30 days. Sign your waiver, claim your classes, and pick a time. Sign up and show up.$t$,'Claim my 2 free classes','/member/billing',NULL),
('welcome.waiver','Welcome, waiver reminder','marketing','One quick step before your first class','Almost ready',$t$Hi {{first_name}},

Before your first class we need your signed waiver. It takes about a minute in the member app, and then booking opens.

What to expect: arrive 10 minutes early, wear comfortable clothes, and we provide every kettlebell and mat.$t$,'Sign my waiver','/member/contracts',NULL),
('welcome.book','Welcome, booking prompt','marketing','Pick your first class','Your spot is waiting',$t$Hi {{first_name}},

Classes are capped at 12 in the studio and 10 on Zoom, so every session is coached. Your 2 free intro classes are ready whenever you are.$t$,'Book my first class','/member/bookings',NULL),
('promo.welcome','Promo sign-up, welcome','marketing',$t$You're in: next steps at Drake Fitness$t$,'Thanks for signing up',$t$Hi {{first_name}},

Thanks for signing up. Your 2 free intro classes are waiting: sign your waiver, claim your classes, and choose a time that fits your week.$t$,'Get started','/member/dashboard',NULL),
('promo.reminder','Promo sign-up, reminder','marketing','Book your first session at 95 Tall Oak Ave','Your spot is waiting',$t$Hi {{first_name}},

Most members start with a morning or evening KB Strong class. Sessions are small, coached, and scaled to where you are today, whether you are brand new or returning to training.$t$,'See class times','/member/bookings',NULL),
('promo.last_call','Promo sign-up, last call','marketing','Still want to try 2 classes free?','Your free classes are still here',$t$Hi {{first_name}},

Your 2 free intro classes are still available. If now is not the right time, no problem. If it is, your first class is one tap away.$t$,'Book a class','/member/bookings',NULL),
('intro.class1_followup','Intro class 1, follow-up','marketing','Great first session!','Great first session',$t$Hi {{first_name}},

Nice work in your first class. A little soreness tomorrow is normal and means your body is adapting.

You have 1 free intro class left. Momentum matters: book it within the week.$t$,'Book class 2','/member/bookings',NULL),
('intro.class1_nudge','Intro class 1, nudge','marketing','Your second free class is waiting','Keep your momentum',$t$Hi {{first_name}},

You still have 1 free intro class. Pick a time that works this week and build on what you started.$t$,'Book class 2','/member/bookings',NULL),
('intro.offer_day0','Intro offer, day 0','marketing','How was it? Your first month is $125','First month Unlimited: $125',$t$Hi {{first_name}},

You finished your 2-Class Intro Experience. How did it feel?

For the next 7 days you can start Longevity Unlimited for $125 for your first 4 weeks. That is exactly 50% off the regular $250. Unlimited classes, in studio or on Zoom.$t$,'Claim my $125 first month','/member/billing',NULL),
('intro.offer_day3','Intro offer, day 3','marketing','4 days left: first month Unlimited for $125','4 days left',$t$Hi {{first_name}},

Your $125 first month (50% off $250) is available for 4 more days. Unlimited classes means you can train as often as your week allows.$t$,'Claim my $125 first month','/member/billing',NULL),
('intro.offer_day6','Intro offer, day 6','marketing','Last day for your $125 first month','Last day',$t$Hi {{first_name}},

This is the last day to start Longevity Unlimited for $125 for your first 4 weeks. After today it is the regular $250.

Prefer fewer classes? Foundation is 8 classes every 4 weeks for $225.$t$,'Start my membership','/member/billing',NULL),
('inactive.14d','We missed you, 14 days','marketing','We missed you at Drake Fitness','We missed you',$t$Hi {{first_name}},

It has been a couple of weeks since your last class. Life gets busy. One session is all it takes to get back into rhythm.$t$,'Book a class','/member/bookings',NULL),
('inactive.30d','We missed you, 30 days','marketing','Ready to get moving again?','Come back when you are ready',$t$Hi {{first_name}},

It has been about a month. If something is in the way, like an injury, your schedule, or travel, reply to this email and we will help you find a plan that works.$t$,'See this week''s classes','/member/bookings',NULL),
('milestone.classes','Class milestone','marketing',$t$That's {{milestone}} classes at Drake Fitness!$t$,$t${{milestone}} classes$t$,$t$Hi {{first_name}},

You just completed class number {{milestone}}. That is real consistency, and it is exactly how strength and mobility are built. We are proud to coach you.$t$,'Book the next one','/member/bookings',NULL),
('milestone.birthday','Birthday','marketing','Happy birthday from Drake Fitness','Happy birthday',$t$Hi {{first_name}},

Happy birthday from all of us at Drake Fitness. Here is to another strong year of moving well.$t$,'Book a birthday class','/member/bookings',NULL),
('milestone.anniversary','Membership anniversary','marketing',$t$Happy {{years}}-year anniversary at Drake Fitness$t$,'Thank you for training with us',$t$Hi {{first_name}},

Today marks {{years}} year(s) as a Drake Fitness member. Thank you for being part of this community.$t$,'Book a class','/member/bookings',NULL),
('winback.day30','Win-back, 30 days','marketing','Your spot is still here','We would love to have you back',$t$Hi {{first_name}},

It has been a month since your membership ended. Whenever you are ready, coming back takes one tap: Foundation is 8 classes every 4 weeks for $225 and Longevity Unlimited is $250.$t$,'See membership options','/member/billing',NULL),
('winback.day60','Win-back, 60 days','marketing','Train with us again','Pick up where you left off',$t$Hi {{first_name}},

Strength comes back faster than you think. Not ready for a membership? A 10-class pack ($350, valid 6 months) or a $40 drop-in lets you train on your own schedule.$t$,'See options','/member/billing',NULL),
('winback.day90','Win-back, 90 days','marketing','One last note from Drake Fitness','The door is always open',$t$Hi {{first_name}},

This is our last note for now. If your goals or schedule change, we would be glad to coach you again at 95 Tall Oak Ave or on Zoom.$t$,'Visit the member app','/member/dashboard',NULL);

-- ===== Sequences =====
ALTER TABLE public.message_sequences
  ADD COLUMN IF NOT EXISTS trigger_label text,
  ADD COLUMN IF NOT EXISTS stop_condition text NOT NULL DEFAULT 'none' CHECK (stop_condition IN ('none','has_booking','booked_again','paid_member','payment_resolved','resubscribed'));
COMMENT ON COLUMN public.message_sequences.steps IS 'DEPRECATED: replaced by sequence_steps';

CREATE TABLE public.sequence_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sequence_id uuid NOT NULL REFERENCES public.message_sequences(id) ON DELETE CASCADE,
  step_order integer NOT NULL CHECK (step_order >= 0),
  delay_hours integer NOT NULL CHECK (delay_hours BETWEEN 0 AND 4320),
  template_key text NOT NULL REFERENCES public.message_templates(key),
  UNIQUE (sequence_id, step_order)
);
CREATE INDEX idx_sequence_steps_template ON public.sequence_steps (template_key);
GRANT SELECT, UPDATE ON public.sequence_steps TO authenticated;
GRANT ALL ON public.sequence_steps TO service_role;
ALTER TABLE public.sequence_steps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read sequence steps" ON public.sequence_steps FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can edit sequence steps" ON public.sequence_steps FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.sequence_enrollments
  ADD COLUMN IF NOT EXISTS stop_reason text,
  ADD COLUMN IF NOT EXISTS context jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.sequence_enrollments DROP CONSTRAINT IF EXISTS sequence_enrollments_status_check;
ALTER TABLE public.sequence_enrollments ADD CONSTRAINT sequence_enrollments_status_check CHECK (status IN ('active','paused','completed','cancelled'));
CREATE INDEX IF NOT EXISTS idx_sequence_enrollments_due ON public.sequence_enrollments (next_send_at) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_sequence_enrollments_user ON public.sequence_enrollments (user_id);

UPDATE public.message_sequences SET slug = 'welcome', name = 'Welcome (new account)', description = 'Welcome, waiver reminder and first-booking prompt for new accounts.', trigger_label = 'New account without an ad campaign', stop_condition = 'has_booking', is_active = true WHERE slug = 'intro_welcome';
UPDATE public.message_sequences SET slug = 'promo_signup', name = 'Promo / landing-page sign-up', description = 'Follow-up for people who signed up from an ad or landing page.', trigger_label = 'New account that arrived from a campaign link', stop_condition = 'paid_member', is_active = true WHERE slug = 'promo_followup';
INSERT INTO public.message_sequences (slug, name, description, trigger_label, stop_condition) VALUES
  ('welcome', 'Welcome (new account)', 'Welcome, waiver reminder and first-booking prompt for new accounts.', 'New account without an ad campaign', 'has_booking'),
  ('promo_signup', 'Promo / landing-page sign-up', 'Follow-up for people who signed up from an ad or landing page.', 'New account that arrived from a campaign link', 'paid_member'),
  ('intro_class_1', 'Intro class 1 attended', 'Check-in after the first free class with a prompt to book the second.', 'First intro class checked in', 'booked_again'),
  ('intro_offer', 'Intro class 2 attended: $125 offer', 'First Month Unlimited offer on day 0, 3 and 6 after the second intro class.', 'Second intro class checked in', 'paid_member'),
  ('dunning', 'Failed payment', 'Day 0, 3 and 7 notices after a membership payment fails.', 'Membership payment fails', 'payment_resolved'),
  ('winback', 'Win-back', 'Notes at 30, 60 and 90 days after a membership ends.', 'Membership cancelled', 'resubscribed')
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.sequence_steps (sequence_id, step_order, delay_hours, template_key)
SELECT s.id, v.step_order, v.delay_hours, v.template_key
FROM (VALUES
  ('welcome',0,0,'welcome.day0'),('welcome',1,48,'welcome.waiver'),('welcome',2,120,'welcome.book'),
  ('promo_signup',0,0,'promo.welcome'),('promo_signup',1,72,'promo.reminder'),('promo_signup',2,168,'promo.last_call'),
  ('intro_class_1',0,2,'intro.class1_followup'),('intro_class_1',1,72,'intro.class1_nudge'),
  ('intro_offer',0,3,'intro.offer_day0'),('intro_offer',1,72,'intro.offer_day3'),('intro_offer',2,144,'intro.offer_day6'),
  ('dunning',0,0,'billing.failed_day0'),('dunning',1,72,'billing.failed_day3'),('dunning',2,168,'billing.failed_day7'),
  ('winback',0,720,'winback.day30'),('winback',1,1440,'winback.day60'),('winback',2,2160,'winback.day90')
) AS v(slug, step_order, delay_hours, template_key)
JOIN public.message_sequences s ON s.slug = v.slug
ON CONFLICT (sequence_id, step_order) DO NOTHING;

-- ===== Sign-up attribution =====
CREATE TABLE public.signup_attribution (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  landing_path text, referrer text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.signup_attribution TO authenticated;
GRANT ALL ON public.signup_attribution TO service_role;
ALTER TABLE public.signup_attribution ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read sign-up sources" ON public.signup_attribution FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Members can read own sign-up source" ON public.signup_attribution FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- ===== Private Zoom links =====
CREATE TABLE public.class_join_links (
  class_id uuid PRIMARY KEY REFERENCES public.classes(id) ON DELETE CASCADE,
  join_url text NOT NULL CHECK (join_url ~ '^https://' AND length(join_url) <= 500),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_join_links TO authenticated;
GRANT ALL ON public.class_join_links TO service_role;
ALTER TABLE public.class_join_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can manage join links" ON public.class_join_links FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Coaches can read join links" ON public.class_join_links FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'coach'));
COMMENT ON COLUMN public.classes.zoom_link IS 'DEPRECATED: replaced by class_join_links (this table is publicly readable)';
COMMENT ON COLUMN public.class_schedules.zoom_link IS 'DEPRECATED: replaced by class_join_links (this table is publicly readable)';

-- ===== Outbox bookkeeping =====
ALTER TABLE public.domain_events ADD COLUMN IF NOT EXISTS locked_at timestamptz;
ALTER TABLE public.message_deliveries ADD COLUMN IF NOT EXISTS category text, ADD COLUMN IF NOT EXISTS subject text;
CREATE INDEX IF NOT EXISTS idx_message_deliveries_cap ON public.message_deliveries (user_id, category, created_at DESC) WHERE status = 'sent';

-- ===== Sequence helpers =====
CREATE OR REPLACE FUNCTION public.enroll_in_sequence_internal(_user_id uuid, _slug text, _context jsonb DEFAULT '{}'::jsonb, _restart boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_seq uuid; v_delay integer; v_rows integer;
BEGIN
  SELECT s.id, st.delay_hours INTO v_seq, v_delay FROM public.message_sequences s
    JOIN public.sequence_steps st ON st.sequence_id = s.id AND st.step_order = 0
   WHERE s.slug = _slug;
  IF v_seq IS NULL OR _user_id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.sequence_enrollments (sequence_id, user_id, current_step, status, next_send_at, enrolled_at, context)
  VALUES (v_seq, _user_id, 0, 'active', now() + make_interval(hours => v_delay), now(), COALESCE(_context, '{}'::jsonb))
  ON CONFLICT (sequence_id, user_id) DO UPDATE
    SET current_step = 0, status = 'active', next_send_at = EXCLUDED.next_send_at, enrolled_at = now(), completed_at = NULL, stop_reason = NULL, context = EXCLUDED.context
    WHERE _restart AND public.sequence_enrollments.status IN ('completed', 'cancelled');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END $$;

CREATE OR REPLACE FUNCTION public.sequence_stop_reason_internal(_condition text, _user_id uuid, _enrolled_at timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_paid boolean;
BEGIN
  v_paid := EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
                     WHERE m.user_id = _user_id AND p.billing_interval = 'four_week' AND m.status IN ('active', 'paused'));
  IF _condition = 'has_booking' AND EXISTS (SELECT 1 FROM public.bookings WHERE user_id = _user_id AND status <> 'cancelled') THEN RETURN 'Booked a class'; END IF;
  IF _condition = 'booked_again' AND ((SELECT count(*) FROM public.bookings WHERE user_id = _user_id AND status <> 'cancelled') >= 2 OR v_paid) THEN RETURN 'Booked the next class'; END IF;
  IF _condition = 'paid_member' AND v_paid THEN RETURN 'Became a paying member'; END IF;
  IF _condition = 'resubscribed' AND v_paid THEN RETURN 'Re-subscribed'; END IF;
  IF _condition = 'payment_resolved' AND NOT EXISTS (SELECT 1 FROM public.memberships WHERE user_id = _user_id AND status = 'past_due') THEN RETURN 'Payment resolved'; END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.advance_sequences_internal()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE e record; st record; nx record; v_reason text; v_sent integer := 0;
BEGIN
  FOR e IN SELECT en.*, s.stop_condition FROM public.sequence_enrollments en JOIN public.message_sequences s ON s.id = en.sequence_id
            WHERE en.status = 'active' AND s.is_active AND en.next_send_at <= now() ORDER BY en.next_send_at LIMIT 300 FOR UPDATE OF en SKIP LOCKED LOOP
    v_reason := public.sequence_stop_reason_internal(e.stop_condition, e.user_id, e.enrolled_at);
    IF v_reason IS NOT NULL THEN
      UPDATE public.sequence_enrollments SET status = 'cancelled', stop_reason = v_reason, completed_at = now() WHERE id = e.id;
      CONTINUE;
    END IF;
    SELECT * INTO st FROM public.sequence_steps WHERE sequence_id = e.sequence_id AND step_order = e.current_step;
    IF NOT FOUND THEN
      UPDATE public.sequence_enrollments SET status = 'completed', completed_at = now() WHERE id = e.id;
      CONTINUE;
    END IF;
    INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
    VALUES (st.template_key, e.user_id, 'sequence_enrollment', e.id, e.context || jsonb_build_object('enrollment_id', e.id, 'step', e.current_step),
            'seq:' || e.id::text || ':' || extract(epoch FROM e.enrolled_at)::bigint::text || ':' || e.current_step::text)
    ON CONFLICT (idempotency_key) DO NOTHING;
    v_sent := v_sent + 1;
    SELECT * INTO nx FROM public.sequence_steps WHERE sequence_id = e.sequence_id AND step_order > e.current_step ORDER BY step_order LIMIT 1;
    IF NOT FOUND THEN
      UPDATE public.sequence_enrollments SET status = 'completed', current_step = e.current_step + 1, completed_at = now() WHERE id = e.id;
    ELSE
      UPDATE public.sequence_enrollments SET current_step = nx.step_order, next_send_at = e.enrolled_at + make_interval(hours => nx.delay_hours) WHERE id = e.id;
    END IF;
  END LOOP;
  RETURN v_sent;
END $$;

-- ===== Event-driven triggers =====
CREATE OR REPLACE FUNCTION public.handle_internal_domain_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_total integer; v_intro boolean;
BEGIN
  IF NEW.event_type <> 'class.attended' THEN RETURN NEW; END IF;
  NEW.status := 'skipped'; NEW.processed_at := now();
  BEGIN
    SELECT count(*)::int INTO v_total FROM public.bookings WHERE user_id = NEW.user_id AND checked_in;
    v_intro := EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.user_id = NEW.user_id AND p.billing_price_key = 'drake_intro_free')
           AND NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.user_id = NEW.user_id AND p.billing_interval = 'four_week' AND m.status IN ('active', 'past_due', 'paused'));
    IF v_intro AND v_total = 1 THEN PERFORM public.enroll_in_sequence_internal(NEW.user_id, 'intro_class_1');
    ELSIF v_intro AND v_total = 2 THEN PERFORM public.enroll_in_sequence_internal(NEW.user_id, 'intro_offer'); END IF;
    IF v_total IN (10, 50, 100) THEN
      INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
      VALUES ('milestone.classes', NEW.user_id, 'profile', NEW.user_id, jsonb_build_object('milestone', v_total), 'milestone.classes:' || NEW.user_id::text || ':' || v_total::text)
      ON CONFLICT (idempotency_key) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'attendance follow-up failed for %: %', NEW.user_id, SQLERRM;
  END;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_handle_internal_domain_event ON public.domain_events;
CREATE TRIGGER trg_handle_internal_domain_event BEFORE INSERT ON public.domain_events FOR EACH ROW EXECUTE FUNCTION public.handle_internal_domain_event();

CREATE OR REPLACE FUNCTION public.enqueue_membership_dunning_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    BEGIN
      IF NEW.status = 'past_due' THEN
        PERFORM public.enroll_in_sequence_internal(NEW.user_id, 'dunning', jsonb_build_object('membership_id', NEW.id, 'environment', NEW.environment), true);
      ELSIF NEW.status = 'cancelled' AND NEW.stripe_subscription_id IS NOT NULL THEN
        INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
        VALUES ('membership.cancelled', NEW.user_id, 'membership', NEW.id, jsonb_build_object('membership_id', NEW.id, 'environment', NEW.environment), 'membership.cancelled:' || NEW.id::text)
        ON CONFLICT (idempotency_key) DO NOTHING;
        PERFORM public.enroll_in_sequence_internal(NEW.user_id, 'winback', jsonb_build_object('membership_id', NEW.id), true);
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'membership messaging failed for %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.enqueue_invoice_receipt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_new boolean := true;
BEGIN
  IF TG_OP = 'UPDATE' THEN v_new := OLD.status IS DISTINCT FROM 'paid'; END IF;
  IF NEW.status = 'paid' AND NEW.amount_paid > 0 AND v_new THEN
    BEGIN
      INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
      VALUES ('payment.receipt', NEW.user_id, 'invoice', NEW.id, jsonb_build_object('invoice_id', NEW.id, 'environment', NEW.environment), 'payment.receipt:' || NEW.id::text)
      ON CONFLICT (idempotency_key) DO NOTHING;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'receipt not queued for %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enqueue_invoice_receipt ON public.invoices;
CREATE TRIGGER trg_enqueue_invoice_receipt AFTER INSERT OR UPDATE ON public.invoices FOR EACH ROW EXECUTE FUNCTION public.enqueue_invoice_receipt();

CREATE OR REPLACE FUNCTION public.audit_role_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata) VALUES (auth.uid(), 'role.revoke', 'member', OLD.user_id::text, jsonb_build_object('role', OLD.role));
    RETURN OLD;
  END IF;
  IF NEW.role <> 'member' THEN
    INSERT INTO public.audit_log (actor_id, action, target_type, target_id, metadata) VALUES (auth.uid(), 'role.grant', 'member', NEW.user_id::text, jsonb_build_object('role', NEW.role));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_audit_role_change ON public.user_roles;
CREATE TRIGGER trg_audit_role_change AFTER INSERT OR DELETE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.audit_role_change();

-- ===== Hourly sweep =====
CREATE OR REPLACE FUNCTION public.run_messaging_sweep()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_tz text; v_today date; v_queued integer := 0; v_rows integer; v_steps integer; v_sessions integer := 0; v_expired integer := 0; r record;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('messaging-sweep', 0));
  SELECT timezone INTO v_tz FROM public.app_settings WHERE id = 1;
  v_today := (now() AT TIME ZONE v_tz)::date;

  -- Recover events a crashed worker left locked.
  UPDATE public.domain_events SET status = 'pending', locked_at = NULL WHERE status = 'processing' AND locked_at < now() - interval '15 minutes';

  -- New accounts that never reached the app after sign-up still get their welcome.
  FOR r IN SELECT p.id, a.utm_campaign FROM public.profiles p LEFT JOIN public.signup_attribution a ON a.user_id = p.id
            WHERE p.created_at BETWEEN now() - interval '3 days' AND now() - interval '30 minutes'
              AND NOT EXISTS (SELECT 1 FROM public.sequence_enrollments en WHERE en.user_id = p.id)
              AND NOT EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = p.id) LOOP
    PERFORM public.enroll_in_sequence_internal(r.id, CASE WHEN COALESCE(r.utm_campaign, '') <> '' THEN 'promo_signup' ELSE 'welcome' END, jsonb_build_object('campaign', r.utm_campaign));
  END LOOP;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'class.reminder_24h', b.user_id, 'booking', b.id, jsonb_build_object('schedule_id', s.id, 'booking_id', b.id), 'class.reminder_24h:' || b.id::text
    FROM public.bookings b JOIN public.class_schedules s ON s.id = b.schedule_id
   WHERE b.status = 'confirmed' AND s.status = 'scheduled' AND s.start_time > now() + interval '23 hours' AND s.start_time <= now() + interval '25 hours' AND b.booked_at < s.start_time - interval '26 hours'
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'class.reminder_2h', b.user_id, 'booking', b.id, jsonb_build_object('schedule_id', s.id, 'booking_id', b.id), 'class.reminder_2h:' || b.id::text
    FROM public.bookings b JOIN public.class_schedules s ON s.id = b.schedule_id
   WHERE b.status = 'confirmed' AND s.status = 'scheduled' AND s.start_time > now() + interval '90 minutes' AND s.start_time <= now() + interval '150 minutes' AND b.booked_at < s.start_time - interval '3 hours'
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'billing.renewal_notice', m.user_id, 'membership', m.id, jsonb_build_object('membership_id', m.id, 'environment', m.environment), 'billing.renewal_notice:' || m.id::text || ':' || to_char(m.billing_period_end, 'YYYYMMDD')
    FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
   WHERE m.status = 'active' AND p.billing_interval = 'four_week' AND m.stripe_subscription_id IS NOT NULL AND NOT COALESCE(m.cancel_at_period_end, false)
     AND m.billing_period_end > now() + interval '60 hours' AND m.billing_period_end <= now() + interval '84 hours'
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'balance.due', i.user_id, 'invoice', i.id, jsonb_build_object('invoice_id', i.id, 'environment', i.environment), 'balance.due:' || i.id::text || ':' || to_char(now(), 'IYYYIW')
    FROM public.invoices i WHERE i.status = 'open' AND i.amount_due > i.amount_paid AND i.created_at < now() - interval '10 days'
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'credits.low', m.user_id, 'membership', m.id, jsonb_build_object('environment', m.environment, 'credits', w.balance), 'credits.low:' || m.id::text || ':' || to_char(m.billing_period_end, 'YYYYMMDD')
    FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
    CROSS JOIN LATERAL (SELECT public.wallet_balance_internal(m.user_id, m.environment) AS balance) w
   WHERE m.status = 'active' AND p.billing_interval = 'four_week' AND NOT COALESCE(p.unlimited_classes, false) AND m.environment IS NOT NULL
     AND w.balance BETWEEN 1 AND 2 AND m.billing_period_end > now() + interval '5 days'
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'pack.expiring', k.user_id, 'credit_pack', k.id, jsonb_build_object('pack_id', k.id, 'credits', k.remaining, 'expires_at', k.expires_at), 'pack.expiring:' || k.id::text
    FROM (SELECT cp.*, (SELECT COALESCE(sum(l.delta), 0)::int FROM public.credit_ledger l WHERE l.pack_id = cp.id) AS remaining FROM public.credit_packs cp) k
   WHERE k.remaining > 0 AND k.expires_at > now() AND k.expires_at <= now() + interval '7 days'
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT CASE WHEN l.last_class <= now() - interval '30 days' THEN 'inactive.30d' ELSE 'inactive.14d' END, l.user_id, 'profile', l.user_id, '{}'::jsonb,
         CASE WHEN l.last_class <= now() - interval '30 days' THEN 'inactive.30d:' ELSE 'inactive.14d:' END || l.user_id::text || ':' || to_char(l.last_class, 'YYYYMMDD')
    FROM (SELECT b.user_id, max(s.start_time) AS last_class FROM public.bookings b JOIN public.class_schedules s ON s.id = b.schedule_id
           WHERE b.status IN ('completed', 'confirmed') AND s.start_time < now() GROUP BY b.user_id) l
   WHERE ((l.last_class <= now() - interval '14 days' AND l.last_class > now() - interval '16 days') OR (l.last_class <= now() - interval '30 days' AND l.last_class > now() - interval '32 days'))
     AND NOT EXISTS (SELECT 1 FROM public.bookings b JOIN public.class_schedules s ON s.id = b.schedule_id WHERE b.user_id = l.user_id AND b.status = 'confirmed' AND s.start_time >= now())
     AND EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = l.user_id AND m.status IN ('active', 'past_due'))
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'milestone.birthday', p.id, 'profile', p.id, '{}'::jsonb, 'milestone.birthday:' || p.id::text || ':' || extract(year FROM v_today)::text
    FROM public.profiles p
   WHERE p.date_of_birth IS NOT NULL AND extract(month FROM p.date_of_birth) = extract(month FROM v_today) AND extract(day FROM p.date_of_birth) = extract(day FROM v_today)
     AND EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = p.id AND m.status IN ('active', 'past_due', 'paused'))
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  INSERT INTO public.domain_events (event_type, user_id, entity_type, entity_id, payload, idempotency_key)
  SELECT 'milestone.anniversary', f.user_id, 'profile', f.user_id, jsonb_build_object('years', extract(year FROM v_today)::int - extract(year FROM f.first_day)::int),
         'milestone.anniversary:' || f.user_id::text || ':' || extract(year FROM v_today)::text
    FROM (SELECT m.user_id, min((m.created_at AT TIME ZONE v_tz)::date) AS first_day FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
           WHERE p.billing_interval IN ('four_week', 'month') GROUP BY m.user_id) f
   WHERE extract(year FROM v_today) > extract(year FROM f.first_day) AND extract(month FROM f.first_day) = extract(month FROM v_today) AND extract(day FROM f.first_day) = extract(day FROM v_today)
     AND EXISTS (SELECT 1 FROM public.memberships m WHERE m.user_id = f.user_id AND m.status IN ('active', 'past_due', 'paused'))
  ON CONFLICT (idempotency_key) DO NOTHING;
  GET DIAGNOSTICS v_rows = ROW_COUNT; v_queued := v_queued + v_rows;

  v_steps := public.advance_sequences_internal();

  -- Expire finished class packs.
  FOR r IN SELECT cp.id, cp.user_id, cp.environment, (SELECT COALESCE(sum(l.delta), 0)::int FROM public.credit_ledger l WHERE l.pack_id = cp.id) AS remaining
             FROM public.credit_packs cp WHERE cp.expires_at <= now() LOOP
    IF r.remaining > 0 AND NOT EXISTS (SELECT 1 FROM public.credit_ledger WHERE reference_id = 'pack-expire:' || r.id::text) THEN
      INSERT INTO public.credit_ledger (user_id, delta, entry_type, reason, reference_id, environment, pack_id)
      VALUES (r.user_id, -r.remaining, 'expire', 'Class pack expired', 'pack-expire:' || r.id::text, r.environment, r.id);
      v_expired := v_expired + r.remaining;
    END IF;
  END LOOP;

  -- End 30-day intro passes and expire their unused credits (unless the member moved to a paid plan).
  FOR r IN SELECT m.id, m.user_id, m.environment FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id
            WHERE p.billing_price_key = 'drake_intro_free' AND m.status = 'active' AND m.billing_period_end < now() AND m.environment IS NOT NULL LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(r.user_id::text || r.environment, 0));
    UPDATE public.memberships SET status = 'expired' WHERE id = r.id;
    IF NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.membership_plans p ON p.id = m.plan_id WHERE m.user_id = r.user_id AND m.environment = r.environment AND p.billing_interval = 'four_week' AND m.status IN ('active', 'past_due', 'paused'))
       AND public.membership_pool_balance_internal(r.user_id, r.environment) > 0 THEN
      v_rows := public.membership_pool_balance_internal(r.user_id, r.environment);
      INSERT INTO public.credit_ledger (user_id, membership_id, delta, entry_type, reason, reference_id, environment)
      VALUES (r.user_id, r.id, -v_rows, 'expire', 'Intro pass ended', 'intro-expire:' || r.id::text, r.environment);
      PERFORM public.sync_credit_cache_internal(r.user_id, r.environment);
      v_expired := v_expired + v_rows;
    END IF;
  END LOOP;

  v_sessions := public.generate_class_sessions(NULL);
  RETURN jsonb_build_object('messages_queued', v_queued, 'sequence_steps', v_steps, 'credits_expired', v_expired, 'sessions_added', v_sessions);
END $$;

CREATE OR REPLACE FUNCTION public.claim_domain_events(_limit integer DEFAULT 40, _user_id uuid DEFAULT NULL)
RETURNS SETOF public.domain_events LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  RETURN QUERY
  UPDATE public.domain_events d SET status = 'processing', locked_at = now(), attempts = d.attempts + 1
   WHERE d.id IN (
     SELECT c.id FROM public.domain_events c
      WHERE c.status IN ('pending', 'failed') AND c.next_attempt_at <= now() AND c.attempts < c.max_attempts AND (_user_id IS NULL OR c.user_id = _user_id)
      ORDER BY c.created_at LIMIT LEAST(GREATEST(_limit, 1), 100) FOR UPDATE SKIP LOCKED)
  RETURNING d.*;
END $$;

-- ===== Member-facing =====
CREATE OR REPLACE FUNCTION public.register_signup(_attribution jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := auth.uid(); v_created timestamptz; v_campaign text; v_enrolled boolean := false;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT created_at INTO v_created FROM public.profiles WHERE id = v_user;
  IF v_created IS NULL THEN RETURN jsonb_build_object('enrolled', false); END IF;
  IF v_created > now() - interval '14 days' THEN
    INSERT INTO public.signup_attribution (user_id, utm_source, utm_medium, utm_campaign, utm_content, landing_path, referrer)
    VALUES (v_user, left(_attribution->>'utm_source', 120), left(_attribution->>'utm_medium', 120), left(_attribution->>'utm_campaign', 120), left(_attribution->>'utm_content', 120), left(_attribution->>'landing_path', 300), left(_attribution->>'referrer', 300))
    ON CONFLICT (user_id) DO NOTHING;
    SELECT utm_campaign INTO v_campaign FROM public.signup_attribution WHERE user_id = v_user;
    IF NOT EXISTS (SELECT 1 FROM public.sequence_enrollments WHERE user_id = v_user) AND NOT EXISTS (SELECT 1 FROM public.memberships WHERE user_id = v_user) THEN
      v_enrolled := public.enroll_in_sequence_internal(v_user, CASE WHEN COALESCE(v_campaign, '') <> '' THEN 'promo_signup' ELSE 'welcome' END, jsonb_build_object('campaign', v_campaign));
      IF v_enrolled THEN PERFORM public.advance_sequences_internal(); END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object('enrolled', v_enrolled);
END $$;

CREATE OR REPLACE FUNCTION public.class_join_link(_schedule_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid := auth.uid(); v_class uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT class_id INTO v_class FROM public.class_schedules WHERE id = _schedule_id;
  IF NOT (public.has_role(v_user, 'admin') OR public.has_role(v_user, 'coach')
          OR EXISTS (SELECT 1 FROM public.bookings WHERE user_id = v_user AND schedule_id = _schedule_id AND status <> 'cancelled')) THEN
    RAISE EXCEPTION 'Book this class to get the join link';
  END IF;
  RETURN (SELECT join_url FROM public.class_join_links WHERE class_id = v_class);
END $$;

CREATE OR REPLACE FUNCTION public.apply_unsubscribe(_token uuid, _scope text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_user uuid; v_email text;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service access required'; END IF;
  SELECT user_id INTO v_user FROM public.communication_preferences WHERE unsubscribe_token = _token;
  IF v_user IS NULL THEN RETURN NULL; END IF;
  IF _scope = 'marketing' THEN UPDATE public.communication_preferences SET email_marketing = false WHERE user_id = v_user;
  ELSIF _scope = 'all' THEN UPDATE public.communication_preferences SET email_marketing = false, email_opt_in = false WHERE user_id = v_user;
  ELSIF _scope = 'resubscribe' THEN UPDATE public.communication_preferences SET email_marketing = true, email_opt_in = true WHERE user_id = v_user;
  ELSIF _scope <> 'check' THEN RAISE EXCEPTION 'Invalid scope'; END IF;
  SELECT email INTO v_email FROM public.profiles WHERE id = v_user;
  RETURN left(v_email, 2) || '***' || substring(v_email FROM position('@' IN v_email));
END $$;

REVOKE ALL ON FUNCTION public.enroll_in_sequence_internal(uuid, text, jsonb, boolean), public.sequence_stop_reason_internal(text, uuid, timestamptz), public.advance_sequences_internal(),
  public.handle_internal_domain_event(), public.enqueue_invoice_receipt(), public.audit_role_change(), public.create_default_communication_preferences(),
  public.run_messaging_sweep(), public.claim_domain_events(integer, uuid), public.apply_unsubscribe(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enroll_in_sequence_internal(uuid, text, jsonb, boolean), public.advance_sequences_internal(), public.run_messaging_sweep(), public.claim_domain_events(integer, uuid), public.apply_unsubscribe(uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.register_signup(jsonb), public.class_join_link(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_signup(jsonb), public.class_join_link(uuid) TO authenticated, service_role;