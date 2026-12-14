import { Link } from 'react-router-dom';
import LegalPage from '@/components/legal/LegalPage';
import { STUDIO_POLICY } from '../../supabase/functions/_shared/studioPolicy';

const section = 'space-y-3';
const heading = 'mb-3 text-2xl font-semibold';

export default function Terms() {
  return (
    <LegalPage
      title="Terms of Service"
      description="Drake Fitness terms for memberships, class bookings, virtual training, cancellations, website use and dispute resolution."
      path="/terms"
    >
      <section className={section}>
        <h2 className={heading}>Agreement to these terms</h2>
        <p>These Terms of Service govern your use of the Drake Fitness website, member app, classes, training and related services. By using them, you agree to these terms and any signed agreement that applies to your participation. If you do not agree, do not use the services.</p>
        <p>You must be at least 18 to create an account or sign for yourself. A parent or legal guardian must sign for a minor participant. You are responsible for accurate account information and for keeping your sign-in credentials secure.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Memberships and automatic renewal</h2>
        <ul>
          <li><strong>Foundation / Gold:</strong> $225 every 4 weeks for 8 classes per cycle.</li>
          <li><strong>Longevity / VIP Unlimited:</strong> $250 every 4 weeks for unlimited classes.</li>
          <li><strong>First Month Unlimited:</strong> for eligible new members, $125 for the first 4 weeks, then $250 every 4 weeks.</li>
        </ul>
        <p>Memberships renew automatically every 4 weeks until cancelled. Prices are in US dollars. Applicable tax and the amount due are shown before payment. By completing a recurring-membership purchase, you authorize Drake Fitness and its payment processor to charge the payment method you provide at the disclosed interval.</p>
        <p>There is no long-term membership commitment, finance charge or promissory note. Pricing changes will be communicated in advance as required by law and will not alter a charge you have already authorized without a new disclosure.</p>
      </section>

      <section id="cancellation-rights" className={`${section} scroll-mt-32`}>
        <h2 className={heading}>Membership cancellation and refunds</h2>
        <p>You can cancel online at any time under <strong>Membership &amp; Billing → Manage payments &amp; cancellation</strong>. You do not need to give 30 days' notice. Cancellation stops future renewals; your membership remains available through the end of the paid cycle. Partial cycles are not refunded except where required by law or expressly agreed in writing by Drake Fitness.</p>
        <h3 className="pt-3 text-xl">Customer's Right to Cancel — South Carolina</h3>
        <p>For a prepaid or credit contract covered by the South Carolina Physical Fitness Services Act, you may cancel this contract by sending notice of your wish to cancel to Drake Fitness before midnight of the third business day after you sign the contract. “Business day” means Monday through Friday, excluding state and federal holidays. This notice must be sent by certified mail to:</p>
        <address className="not-italic font-medium">Drake Fitness<br />95 Tall Oak Ave, Suite 102<br />Charleston, SC 29407</address>
        <p>Within 30 days of receipt of this notice, Drake Fitness will return any payments made and any note or other evidence of indebtedness. If you use the facilities or services, Drake Fitness may deduct a reasonable fee from the payments returned based on the actual fee paid divided on a pro-rata share by the number of days used, as permitted by the Act.</p>
        <h3 className="pt-3 text-xl">Death, disability or permanent relocation</h3>
        <p>For a contract covered by the Act, you or your estate may also cancel at any time by written notice to the address above if the customer dies; has a substantial physical disability, certified by a physician, that makes it permanently impossible to use the center's services; or permanently relocates to a residence over 50 miles from an outlet operated by Drake Fitness, if Drake Fitness cannot arrange use of another center with equivalent major facilities and services.</p>
        <p>Drake Fitness may require information substantiating one of these circumstances. Unearned prepayments and any note or other evidence of indebtedness will be returned as the Act provides, using the fee schedule in effect on the contract date. These cancellation rights affect the financial obligations under the contract and the customer's right to use physical fitness services. More favorable cancellation rights expressly offered in writing remain available.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Class credits, bookings and cancellations</h2>
        <p>Classes may be booked up to 30 days ahead and until 15 minutes before class. {STUDIO_POLICY.classCancellation} Waitlisted members are booked automatically when a place becomes available.</p>
        <p>The 10-Class Flex Pack costs $350, does not renew and is valid for 6 months. A Drop-In costs $40, does not renew and is valid for 30 days. The free 2-Class Intro Experience is valid for 30 days and limited to one per person. Foundation / Gold credits expire at renewal unless the studio has enabled its rollover setting.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Assumption of risk and virtual participation</h2>
        <p>Exercise involves inherent and other risks, including serious injury and death. These risks apply to activities at the studio, outdoors, at home, at another location, and through Zoom, livestreamed, recorded, on-demand or other virtual instruction. For virtual or off-site participation, you are responsible for a safe training area, suitable equipment and obtaining emergency assistance.</p>
        <p>You voluntarily assume the risks of participation to the fullest extent permitted by law. Your separate signed liability waiver contains the complete release and governs if it provides greater detail.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Fitness guidance is not medical care</h2>
        <p>Drake Fitness coaches are fitness professionals, not physicians, physical therapists or other licensed medical providers. Intake information and coaching are used for fitness guidance only and are not medical clearance, diagnosis, treatment or rehabilitation. Consult a qualified medical professional before or during exercise as appropriate. Stop exercising and seek appropriate help for chest discomfort, faintness, severe shortness of breath, acute pain or other concerning symptoms.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Liability and severability</h2>
        <p>To the fullest extent permitted by South Carolina law, the signed waiver releases covered claims arising from participation, including ordinary negligence. Nothing in these terms or the waiver purports to release gross negligence, reckless conduct, intentional misconduct or liability that cannot legally be waived.</p>
        <p>If any provision of these terms or a signed agreement is found unenforceable, that provision will be enforced to the maximum extent permitted and the remaining provisions will continue in effect.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Studio conduct and acceptable use</h2>
        <p>Treat coaches, members and staff respectfully; follow reasonable safety instructions; use equipment properly; and do not interfere with another person's participation. Do not misuse the website or app, attempt unauthorized access, interfere with security, scrape member information, or use the services unlawfully.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Content and third-party services</h2>
        <p>Drake Fitness workouts, videos, text, branding and other content are for your personal use and may not be republished, sold or distributed without permission. Payment, video, map, communication and other third-party services have their own terms and privacy practices. Drake Fitness is not responsible for third-party services it does not control.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Text messages</h2>
        <p>Automated class and account text messages require a separate opt-in. Consent is not a condition of purchase. Message frequency varies and message and data rates may apply. Marketing text messages are not sent through the member messaging system.</p>
        <p>Reply <strong>STOP</strong> to opt out of text messages or <strong>HELP</strong> for help. For support, call <a href="tel:8438175420">(843) 817-5420</a> or email <a href="mailto:david@drake.fitness">david@drake.fitness</a>.</p>
        <p>Carriers are not liable for any delayed or undelivered messages. See our <Link to="/privacy">Privacy Policy</Link> for how we handle mobile information and messaging consent.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Dispute resolution, individual arbitration and class-action waiver</h2>
        <p><strong>Please read this section carefully. It affects how disputes are resolved and includes a jury-trial and class-action waiver.</strong></p>
        <p>Before starting a formal proceeding, contact Drake Fitness with a written description of the dispute and allow 30 days for an informal resolution effort. Except for an individual claim properly brought in small-claims court or a request for temporary injunctive relief to protect intellectual property or confidential information, any dispute arising from or relating to these terms or the services will be resolved by binding individual arbitration under the American Arbitration Association's Consumer Arbitration Rules. The arbitration will take place in Charleston County, South Carolina, or remotely where permitted. The arbitrator may award the same individual relief as a court but may not award relief to other people.</p>
        <p><strong>You and Drake Fitness agree that claims may be brought only individually, not as a plaintiff or class member in a class, collective, consolidated or representative proceeding. You and Drake Fitness waive any right to a jury trial for a dispute subject to arbitration.</strong></p>
        <p>You may opt out of arbitration within 30 days after first accepting these terms by emailing <a href="mailto:david@drake.fitness?subject=Arbitration%20opt-out">david@drake.fitness</a> with the subject “Arbitration opt-out,” your full name and the email address on your account. Opting out does not affect the rest of these terms. If the class-action waiver is found unenforceable as to a claim, that claim must proceed in court rather than arbitration.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Governing law and venue</h2>
        <p>South Carolina law governs these terms without regard to conflict-of-law rules. If a dispute is not subject to arbitration, the state or federal courts serving Charleston County, South Carolina will have exclusive jurisdiction, and you and Drake Fitness consent to that venue.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Changes and contact</h2>
        <p>We may revise these terms for future use and will post a new fixed revision date. Material changes will be presented when required; a revision does not retroactively change a signed document or an already authorized charge.</p>
        <p>Questions or cancellation notices may be directed to Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407; <a href="tel:8438175420">(843) 817-5420</a>; or <a href="mailto:david@drake.fitness">david@drake.fitness</a>. Statutory three-business-day cancellation notices must use the certified-mail method described above.</p>
      </section>
    </LegalPage>
  );
}
