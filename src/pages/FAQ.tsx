import { RELOCATION_FAQ } from '@/data/studioLocation';
import Hero from "@/components/Hero";
import CTASection from "@/components/CTASection";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SEO } from "@/components/SEO";
import { StructuredData, buildFAQSchema, buildBreadcrumbSchema } from "@/components/StructuredData";
import AnimatedSection from "@/components/AnimatedSection";
import { getStaggerDelay } from "@/lib/motionConfig";
import { STUDIO_POLICY } from '../../supabase/functions/_shared/studioPolicy';

const FAQ = () => {
  const faqCategories = [
    {
      category: "Getting Started",
      questions: [
        {
          q: "Do I need experience to join?",
          a: "No experience needed. KB Strong classes are coached and scaled to every level — beginners get guided instruction, experienced athletes get challenged. We meet you where you are, regardless of your starting point.",
        },
        {
          q: "How do I get started?",
          a: "The best way to begin is with our 2-Class Intro Experience (free). This gives you 2 classes over 30 days so you can experience our coaching style and find the right class schedule for you.",
        },
        {
          q: "What should I wear and bring?",
          a: "Wear comfortable athletic clothing you can move in. We train barefoot or in minimal shoes. Bring water and a towel. We provide all equipment including kettlebells, mats, and mobility tools.",
        },
      ],
    },
    {
      category: "Classes & Training",
      questions: [
        {
          q: "Will this help my joint pain?",
          a: "Our mobility-first coaching can be adapted to your needs, but results vary and fitness training is not medical treatment. Tell us about your symptoms and consult a qualified medical professional when appropriate.",
        },
        {
          q: "How big are the classes?",
          a: "We keep classes small (typically 6-12 people) to ensure everyone gets attention, coaching cues, and form corrections from David and our coaching team. You're never just a number in a crowded class.",
        },
        {
          q: "What if I have an injury?",
          a: "We modify movements for every individual. Our priority is keeping you safe while progressively building strength around your limitations. Every session can be adapted to your needs. If you have a serious injury, we recommend starting with 1:1 coaching.",
        },
        {
          q: "Do you offer online classes?",
          a: "Yes. Functional Flow Online classes let you train live with us via Zoom. Perfect if you travel frequently or can't make it to the studio. You'll get the same expert coaching remotely.",
        },
        {
          q: "What's the difference between the class types?",
          a: "Foundation Flow is beginner-friendly and mobility-focused. Functional Strength is our core program blending mobility, kettlebell work, and conditioning. KB Strong — Strength & Mobility — is our core kettlebell strength program. Mobility Reset focuses on recovery and flexibility. Weekend Warrior is our Saturday community class.",
        },
      ],
    },
    {
      category: "Membership & Pricing",
      questions: [
        {
          q: "Do you require long-term contracts?",
          a: STUDIO_POLICY.membershipRenewal,
        },
        {
          q: "What membership should I choose?",
          a: "Foundation Membership (8 classes every 4 weeks, $225) is great for beginners or busy schedules. Longevity Unlimited ($250 every 4 weeks) is our most popular option for consistent training. Both include expert coaching and small group attention.",
        },
        { q: 'How do I cancel or reschedule a booking?', a: STUDIO_POLICY.classCancellation },
        {
          q: "Can I pause my membership?",
          a: "You can request a hold of 1 to 12 weeks in Membership & Billing. Once approved, billing and booking pause at the end of your paid cycle and resume when the hold ends.",
        },
        {
          q: "Do you offer drop-ins?",
          a: "Yes. Drop-in classes are $40 per session. We also offer a 10-Pack Flex Pass ($350) that's valid for 6 months, perfect for irregular schedules.",
        },
      ],
    },
    {
      category: "1:1 Coaching",
      questions: [
        {
          q: "Who is 1:1 coaching for?",
          a: "1:1 coaching is perfect if you're recovering from injury, have specific goals, feel intimidated by group classes, need individualized mobility work, or want accelerated progress with personalized attention.",
        },
        {
          q: "How much does 1:1 coaching cost?",
          a: "Contact us for current 1:1 coaching rates. We offer single sessions and discounted packages.",
        },
        {
          q: "Can I do both group classes and 1:1 coaching?",
          a: "Absolutely! Many members combine group classes for community and consistency with occasional 1:1 sessions for personalized programming and technique refinement.",
        },
      ],
    },
    {
      category: "Facility & Community",
      questions: [
        RELOCATION_FAQ,
        {
          q: "Where are you located?",
          a: "We're located at 95 Tall Oak Ave, Suite 102 in West Ashley, Charleston, SC 29407. We have ample parking and are easily accessible from downtown Charleston and surrounding areas.",
        },
        {
          q: "What are your hours?",
          a: "Classes run Monday-Friday from 6:00 AM to 8:00 PM, and Saturday from 8:00 AM to 11:00 AM. Check our schedule page for specific class times.",
        },
        {
          q: "Is there childcare?",
          a: "We don't offer childcare, but we do have early morning and evening classes to help parents fit training into their schedules.",
        },
        {
          q: "What's the community like?",
          a: "Our community is supportive, non-judgmental, and ego-free. We attract busy adults, parents, former athletes, and people prioritizing long-term health over short-term intensity. Everyone cheers for each other's progress.",
        },
      ],
    },
  ];

  const allFAQs = faqCategories.flatMap(cat => cat.questions);
  const faqSchema = buildFAQSchema(allFAQs);

  return (
    <>
      <SEO
        title="10 Charleston Fitness FAQs Answered | 2026 Guide"
        description="New to Drake Fitness? Answers about what to wear, how classes work, pricing, and why we're different from big-box gyms in Charleston."
        canonical="https://www.drake.fitness/faq"
      />
      <StructuredData data={faqSchema} />
      <StructuredData data={buildBreadcrumbSchema([
        { name: "Home", url: "https://www.drake.fitness" },
        { name: "FAQ", url: "https://www.drake.fitness/faq" }
      ])} />
      
      <main>
      <Hero
        eyebrow="HELP CENTER"
        title="Frequently Asked Questions"
        subtitle="Everything you need to know about Drake Fitness, our classes, and how to get started."
      />

      <section className="py-16 md:py-24 bg-background">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto space-y-12">
            {faqCategories.map((category, catIndex) => (
              <AnimatedSection key={catIndex} animation="fadeInUp" delay={getStaggerDelay(catIndex, 0.05)}>
                <h2 className="font-hero text-2xl md:text-3xl font-bold mb-6 text-primary uppercase">
                  {category.category}
                </h2>
                <Accordion type="single" collapsible className="space-y-4">
                  {category.questions.map((faq, qIndex) => (
                    <AccordionItem
                      key={qIndex}
                      value={`${catIndex}-${qIndex}`}
                      className="bg-white border border-border rounded-xl px-6 shadow-card"
                    >
                      <AccordionTrigger className="text-lg font-semibold hover:no-underline text-left">
                        {faq.q}
                      </AccordionTrigger>
                      <AccordionContent className="text-muted-foreground text-base">
                        {faq.a}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24 bg-muted section-slant-top">
        <div className="container mx-auto px-4 text-center">
          <AnimatedSection animation="fadeInUp">
            <p className="section-eyebrow text-primary">NEED MORE HELP?</p>
            <h2 className="font-hero text-3xl md:text-4xl font-bold mb-4 uppercase">
              Still Have <span className="text-primary">Questions?</span>
            </h2>
            <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
              We're here to help. Reach out and we'll get back to you within 24 hours.
            </p>
          </AnimatedSection>
        </div>
      </section>

      <CTASection
        eyebrow="GET STARTED"
        title="Ready to Get Started?"
        subtitle="2 free classes over 30 days — then unlock your first month for $125."
        ctaText="Try 2 Classes Free"
        ctaLink="https://drakefitness.punchpass.com/catalogs/purchase/pass/254246?check=1773100034"
        variant="primary"
        slanted={true}
      />
    </main>
    </>
  );
};

export default FAQ;
