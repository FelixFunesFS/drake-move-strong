import LegalPage from '@/components/legal/LegalPage';

const section = 'space-y-3';
const heading = 'mb-3 text-2xl font-semibold';

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy Policy"
      description="How Drake Fitness collects, uses, shares and protects account, intake, payment, messaging and website information."
      path="/privacy"
    >
      <section className={section}>
        <h2 className={heading}>Overview</h2>
        <p>This policy explains how Drake Fitness handles information when you visit our website, contact us, complete an intake, create an account, book a class, purchase a membership or use member services. By using the services, you acknowledge the practices described here.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Information we collect</h2>
        <ul>
          <li><strong>Contact and account details:</strong> name, email, phone number, sign-in information, profile details and emergency contacts.</li>
          <li><strong>Health and training information:</strong> intake answers, injuries, medications, goals, limitations, workout activity and coach notes you choose to provide.</li>
          <li><strong>Signed records:</strong> agreement versions, the exact signed wording, drawn signatures, signing time, browser information and adult or parent/guardian attestation.</li>
          <li><strong>Bookings and purchases:</strong> class reservations, attendance, credits, memberships, invoices, payment status and transaction history. Card numbers are handled by Stripe; Drake Fitness does not store full card numbers.</li>
          <li><strong>Communications:</strong> contact-form messages, email and text preferences, consent records, delivery status and opt-outs.</li>
          <li><strong>Device and usage information:</strong> pages visited, referring source, country, browser, operating system, device type, visit duration, page speed, errors and interaction events.</li>
        </ul>
      </section>

      <section className={section}>
        <h2 className={heading}>How we use information</h2>
        <p>We use information to provide and improve training, operate accounts, schedule and manage classes, process payments, maintain signed and financial records, respond to inquiries, send requested communications, protect security, prevent fraud, meet legal obligations and understand website performance. We do not use intake answers to diagnose or treat a medical condition.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Service providers and information sharing</h2>
        <p>We share information with providers only as needed to operate the services, or when required by law, to protect rights and safety, or in a business transfer. We do not sell member health or account information.</p>
        <p>We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes. SMS consent is not shared with affiliates for their marketing or promotional purposes. Service providers may process mobile information only as needed to deliver and support messages.</p>
        <ul>
          <li><strong>Lovable Cloud</strong> provides application hosting, database, authentication, file storage and server functions. Intake PDFs and signed records are stored privately with access controls.</li>
          <li><strong>Stripe</strong> processes cards, memberships, invoices, refunds and payment-method updates. Stripe receives the payment and billing information needed for those services.</li>
          <li><strong>Resend</strong> delivers account, intake, class and membership emails and receives recipient addresses and message content.</li>
          <li><strong>Twilio</strong> delivers opted-in text messages and processes mobile numbers, message content, delivery results and STOP/HELP replies.</li>
          <li><strong>Google Maps, YouTube and Google Fonts</strong> may receive your IP address, browser or device information and may use cookies or similar technology when their maps, videos or fonts load.</li>
        </ul>
      </section>

      <section className={section}>
        <h2 className={heading}>Meta Pixel and advertising</h2>
        <p>The public website uses Meta Pixel. It sends Meta information about page visits and actions such as contact, schedule views, registration and checkout intent. Meta may use cookies or similar identifiers and may associate the information with its services under its own privacy terms. We do not intentionally send Meta your intake answers, health notes, signature images or full payment details.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Lovable visitor analytics</h2>
        <p>Lovable's analytics uses no cookies, stores nothing on the visitor's device, does not keep IP addresses and does not identify visitors. Lovable collects this data for us. <a href="https://lovable.dev/privacy" target="_blank" rel="noopener noreferrer">Lovable's privacy policy</a> explains how it handles it.</p>
        <p>On this site, it records pages visited, where visitors came from, country, browser, operating system and device type, how long visitors stay, how fast pages load, errors, and button and link clicks. We have not added separate application analytics events through Lovable's event interface. Detailed data is kept for 90 days and daily summaries for a year.</p>
        <p>We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and does not identify you.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Cookies and similar technology</h2>
        <p>Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.</p>
        <p>Meta and embedded third-party content may use their own cookies or similar technology. Member authentication also requires browser storage or cookies to keep your session available. Your browser controls can limit some storage, but blocking necessary storage may prevent sign-in or checkout.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Email and text choices</h2>
        <p>Essential booking, account and billing emails are part of the service. Reminder and marketing-email preferences can be changed in Membership &amp; Billing or through an unsubscribe link. Text messages require separate consent, which is not a condition of purchase. Message frequency varies and message and data rates may apply. Reply STOP to cancel or HELP for help. Contact-form marketing consent is separate from consent about an inquiry; the member messaging system does not send marketing texts.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Retention and deletion</h2>
        <p>We keep information only as long as needed for the purposes above, including safety, dispute resolution, accounting, tax, fraud prevention and legal obligations. Signed contracts and payment history may be retained after account deletion. When an account is deleted through the app, the profile is anonymized rather than removing records that must remain attached to financial and legal history; private intake health records are removed as described in the account-deletion workflow. Lovable analytics has the separate retention periods stated above.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Your privacy choices</h2>
        <p>Depending on where you live, you may have rights to request access, correction, deletion or a copy of personal information, and to opt out of marketing. Members can use the privacy controls under Profile → App &amp; privacy. You can also contact us using the details below. We may need to verify your identity and may retain records where law permits or requires.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Security and children</h2>
        <p>We use access controls, private file storage and restricted staff permissions. No internet transmission or storage system is completely secure, so absolute security cannot be guaranteed. Accounts are intended for adults. A parent or legal guardian must review and sign for a minor participant; do not submit a minor's information without the required authority.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Changes and contact</h2>
        <p>We may update this policy and will post a new fixed revision date. Material changes will be communicated when required. Questions and privacy requests may be sent to Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407; <a href="tel:8438175420">(843) 817-5420</a>; or <a href="mailto:david@drake.fitness">david@drake.fitness</a>.</p>
      </section>
    </LegalPage>
  );
}
