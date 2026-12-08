ALTER TABLE public.member_contracts
  ADD COLUMN signed_content text,
  ADD COLUMN signer_capacity text,
  ADD COLUMN minor_name text;

-- Preserve the wording attached to signatures that already exist before changing the active template.
UPDATE public.member_contracts mc
SET signed_content = ct.content
FROM public.contract_templates ct
WHERE ct.id = mc.template_id AND mc.signed_content IS NULL;

ALTER TABLE public.member_contracts
  ADD CONSTRAINT member_contracts_signer_capacity_check
  CHECK (signer_capacity IS NULL OR signer_capacity IN ('adult', 'guardian')) NOT VALID;

COMMENT ON COLUMN public.member_contracts.signed_content IS 'Immutable snapshot of the exact template wording presented for this signature.';
COMMENT ON COLUMN public.member_contracts.signer_capacity IS 'Signer attestation: adult signing for self, or parent/legal guardian signing for a named minor.';
COMMENT ON COLUMN public.member_contracts.minor_name IS 'Minor participant name when a parent/legal guardian signs; never required for an adult signer.';

CREATE OR REPLACE FUNCTION public.enforce_contract_signature()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE t public.contract_templates%ROWTYPE;
BEGIN
  SELECT * INTO t FROM public.contract_templates WHERE id = NEW.template_id;
  IF t.id IS NULL OR NOT COALESCE(t.is_active, false) THEN
    RAISE EXCEPTION 'This document is no longer available to sign.';
  END IF;
  IF NEW.template_version IS DISTINCT FROM t.version THEN
    RAISE EXCEPTION 'This document was updated. Reload the page and read the new version before signing.';
  END IF;
  IF NEW.signer_capacity NOT IN ('adult', 'guardian') THEN
    RAISE EXCEPTION 'Confirm whether you are signing as an adult or as a parent/legal guardian.';
  END IF;
  NEW.minor_name := nullif(left(trim(COALESCE(NEW.minor_name, '')), 200), '');
  IF NEW.signer_capacity = 'guardian' AND NEW.minor_name IS NULL THEN
    RAISE EXCEPTION 'Enter the minor participant''s name.';
  END IF;
  IF NEW.signer_capacity = 'adult' THEN NEW.minor_name := NULL; END IF;
  IF NEW.signature_data IS NOT NULL AND length(NEW.signature_data) > 600000 THEN
    RAISE EXCEPTION 'That signature image is too large. Clear it and sign again.';
  END IF;
  IF COALESCE(t.requires_signature, true) THEN
    IF NEW.signature_data IS NULL OR length(NEW.signature_data) < 500 OR NEW.signature_data !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' THEN
      RAISE EXCEPTION 'Draw your signature before submitting.';
    END IF;
  ELSIF NEW.signature_data IS NOT NULL AND NEW.signature_data !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' THEN
    NEW.signature_data := NULL;
  END IF;
  -- The signed wording and time come from the server, not the browser.
  NEW.signed_content := t.content;
  NEW.signed_at := now();
  NEW.created_at := now();
  NEW.user_agent := left(NEW.user_agent, 400);
  NEW.ip_address := left(NEW.ip_address, 64);
  IF NEW.metadata IS NULL OR jsonb_typeof(NEW.metadata) <> 'object' OR length(NEW.metadata::text) > 2000 THEN
    NEW.metadata := '{}'::jsonb;
  END IF;
  RETURN NEW;
END $function$;

UPDATE public.contract_templates
SET version = version + 1,
    updated_at = now(),
    content = $waiver$# Drake Fitness Liability Waiver and Assumption of Risk

**PLEASE READ CAREFULLY. THIS DOCUMENT AFFECTS YOUR LEGAL RIGHTS.**

## Activities and Locations Covered
This agreement covers all Drake Fitness activities and services, whether at the studio, outdoors, at another location, in your home, or elsewhere. It includes in-person, Zoom, livestreamed, recorded, on-demand and other virtual classes; personal and small-group training; assessments; mobility work; use of equipment; and any independent exercise performed using Drake Fitness instruction or content.

## Assumption of Risk
I understand that exercise and fitness activities involve inherent and other risks, including falls, collisions, equipment failure, muscle or joint injury, abnormal blood pressure, fainting, heart attack, other serious injury, and death. Virtual and off-site participation also involves hazards in the space I choose, including floors, furniture, other people, pets, equipment, lighting, weather and limited supervision. I voluntarily choose to participate and assume these risks to the fullest extent permitted by law.

## Health and Medical Responsibility
Drake Fitness coaches are fitness professionals, not physicians, physical therapists or other licensed medical providers. Drake Fitness does not provide medical clearance, diagnosis, treatment or rehabilitation. Intake information is used for fitness guidance only. I am responsible for consulting a qualified medical professional about exercise and for disclosing relevant injuries, symptoms, medications and health changes. I will stop exercising and seek appropriate help if I experience pain, dizziness, chest discomfort, shortness of breath or other concerning symptoms. For virtual or off-site activity, I am responsible for a safe space, suitable equipment and obtaining emergency assistance.

## Release and Agreement Not to Sue
To the fullest extent permitted by South Carolina law, I release, waive and discharge Drake Fitness, its owners, employees, coaches, contractors and agents from claims, demands, damages and causes of action arising from my participation, including claims based on ordinary negligence. I agree not to sue them for claims covered by this release. This release does not purport to waive liability for gross negligence, reckless conduct, intentional misconduct, or any liability that cannot legally be waived.

## Equipment, Instruction and Personal Choices
I will follow reasonable safety instructions, inspect any equipment or home-training area I use, and use only equipment and movements appropriate for my condition and experience. I understand that I am responsible for my choices, including whether to attempt or modify an exercise, particularly when a coach cannot physically observe or assist me.

## Adults and Minors
By signing, I certify either that I am at least 18 years old and legally competent to sign for myself, or that I am the parent or legal guardian of the minor participant named with this signature and have authority to sign for that minor. A parent or legal guardian accepts responsibility for the minor's participation and agrees to this document on the minor's behalf to the fullest extent permitted by law.

## Severability and Governing Law
If any provision of this document is held invalid or unenforceable, that provision will be enforced to the maximum extent permitted and the remaining provisions will continue in effect. This document is governed by South Carolina law, without regard to conflict-of-law rules.

## Duration and Acknowledgment
This waiver applies to my current and future Drake Fitness participation unless revoked or replaced in a signed writing, subject to any non-waivable rights. I have had the opportunity to ask questions. I have read and understand this document, knowingly accept its terms, and sign voluntarily. I understand that I am giving up legal rights, including rights that may belong to a minor for whom I sign.
$waiver$
WHERE slug = 'liability-waiver';

INSERT INTO public.studio_policies (version, title, body)
SELECT COALESCE(max(version), 0) + 1,
  'Drake Fitness Membership & Studio Policies',
  $policy$Memberships
Foundation / Gold is $225 for 8 classes in each 4-week cycle. Longevity / VIP Unlimited is $250 for unlimited classes in each 4-week cycle. An eligible new member may choose First Month Unlimited for $125 for the first 4 weeks, then $250 every 4 weeks. Prices are in US dollars and applicable tax is shown before payment. Memberships renew automatically every 4 weeks and are charged to the payment method on file until cancelled. There is no finance charge and no promissory note.

Cancelling a Membership
You can cancel any time under Membership & Billing by choosing Manage payments & cancellation. Your membership stays active until the end of the cycle you have already paid for. Partial cycles are not refunded except where required by law or expressly agreed by the studio. You do not need to give 30 days' notice.

Customer's Right to Cancel — South Carolina
For a prepaid or credit contract covered by the South Carolina Physical Fitness Services Act, you may cancel by sending notice of your wish to cancel to Drake Fitness before midnight of the third business day after you sign the contract. Business day means Monday through Friday excluding state and federal holidays. The notice must be sent by certified mail to Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407. Within 30 days of receipt, Drake Fitness will return payments made and any note or other evidence of indebtedness. If you use the facilities or services, the center may deduct a reasonable pro-rata fee permitted by the Act.

Death, Disability or Relocation
For a contract covered by the Act, you or your estate may also cancel at any time by written notice to the address above upon the customer's death; substantial physical disability certified by a physician that makes it permanently impossible to use the center's services; or permanent relocation to a residence over 50 miles from an outlet operated by Drake Fitness, if Drake Fitness cannot arrange use of another center with equivalent major facilities and services. Substantiating information may be required. Unearned prepayments and any note or other evidence of indebtedness will be returned as provided by the Act, using the fee schedule in effect on the contract date. These cancellation rights affect the financial obligations and right to use physical fitness services. Nothing here limits any more favorable cancellation right expressly offered in writing.

Studio Location and Services
Drake Fitness operates at 95 Tall Oak Ave, Suite 102, Charleston, SC 29407. Services include coached group exercise, personal and small-group training, mobility and fitness assessments, and virtual fitness instruction. Available facilities and services are those described on the current schedule and service pages.

Class credits
Unused Foundation / Gold credits expire when your next cycle starts, unless the studio has turned on credit rollover. The 10-Class Flex Pack costs $350, is valid for 6 months from purchase and does not renew. A Drop-In class costs $40, is valid for 30 days and does not renew. The 2-Class Intro Experience is free, valid for 30 days and limited to one per person. Services and fees that are non-refundable must be identified in the applicable agreement; statutory rights are not limited.

Booking and cancelling a class
Classes can be booked up to 30 days ahead and until 15 minutes before the start time. If your plans change, cancel before the class starts and your credit is returned automatically. The app does not currently charge a late-cancellation or no-show penalty. If a class is full you can join the waitlist and will be booked automatically when a spot opens.

Membership holds
You can request a hold of 1 to 12 weeks. Once approved, the hold begins at the end of your current paid cycle. Billing and booking pause during the hold and your membership resumes automatically when it ends.

Payments
If a renewal payment fails we will let you know and try again. Booking pauses if a payment is more than 7 days past due. Contact us promptly with any billing question. Any discretionary refund does not limit rights provided by law.

Safety and Medical Scope
A signed liability waiver is required before you book or purchase. Tell your instructor about any injury or health condition before class. Coaches provide fitness guidance, not medical clearance, diagnosis or treatment. The waiver covers studio, outdoor, off-site, Zoom, livestreamed, recorded and other virtual participation.

Messages
Booking confirmations, class changes and billing notices are always sent by email. Text messages require a separate opt-in. Consent to texts is not a condition of purchase; message frequency varies and message and data rates may apply. Reply STOP to cancel or HELP for help. Reminders, tips and offers can be switched off in Membership & Billing or with the unsubscribe link in any email.

Contact
Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407 · (843) 817-5420 · ddrake311@gmail.com$policy$
FROM public.studio_policies;

ALTER TABLE public.contact_submissions
  ADD COLUMN sms_inquiry_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN sms_marketing_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN sms_consent_text text,
  ADD COLUMN sms_consented_at timestamp with time zone;

COMMENT ON COLUMN public.contact_submissions.sms_inquiry_consent IS 'Visitor affirmatively requested text messages about this inquiry; not a condition of purchase.';
COMMENT ON COLUMN public.contact_submissions.sms_marketing_consent IS 'Separate optional marketing-text consent; automated marketing SMS remains disabled by messaging policy.';