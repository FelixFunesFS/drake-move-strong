import LegalPage from '@/components/legal/LegalPage';

const section = 'space-y-3';
const heading = 'mb-3 text-2xl font-semibold';

export default function Accessibility() {
  return (
    <LegalPage
      title="Accessibility"
      description="Accessibility information and accommodation contacts for the Drake Fitness website, member app and studio services."
      path="/accessibility"
    >
      <section className={section}>
        <h2 className={heading}>Our approach</h2>
        <p>Drake Fitness wants clients and visitors to be able to find information, request services and manage their membership. We aim for clear navigation, readable text, keyboard access, meaningful labels, visible focus indicators, sufficient contrast and layouts that adapt to phones, tablets and desktops.</p>
      </section>
      <section className={section}>
        <h2 className={heading}>Need an accommodation?</h2>
        <p>If any part of the website, app, booking process, waiver or studio service is difficult to use, contact us. Tell us the page or task and the format or assistance you need. We can provide information, help with booking or membership tasks, and discuss a reasonable alternative.</p>
        <ul>
          <li>Call or text <a href="tel:8438175420">(843) 817-5420</a>.</li>
          <li>Email <a href="mailto:ddrake311@gmail.com?subject=Accessibility%20assistance">ddrake311@gmail.com</a> with “Accessibility assistance” in the subject.</li>
          <li>Write to Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407.</li>
        </ul>
      </section>
      <section className={section}>
        <h2 className={heading}>Ongoing improvements and limitations</h2>
        <p>Accessibility is an ongoing practice, not a one-time claim. Some maps, videos, payment screens and other third-party services are controlled by their providers. We welcome specific feedback about barriers and will review it as we improve the service.</p>
      </section>
    </LegalPage>
  );
}
