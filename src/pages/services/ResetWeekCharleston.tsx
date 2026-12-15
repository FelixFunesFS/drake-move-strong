import { Link } from "react-router-dom";
import { SEO } from "@/components/SEO";
import { StructuredData, localBusinessSchema } from "@/components/StructuredData";
import { Button } from "@/components/ui/button";
import AnimatedSection from "@/components/AnimatedSection";
import OptimizedImage from "@/components/OptimizedImage";
import { Check, ArrowRight, User, Dumbbell, Heart } from "lucide-react";
import { INTRO_URL, buildPunchPassUrl } from "@/data/pricing";
import { trackPunchPassClick } from "@/hooks/useMetaPixel";
import { TRUST_STATS } from "@/data/trustStats";
import { STUDIO_ADDRESS, STUDIO_LOCATION } from "@/data/studioLocation";

import heroGroupClass from "@/assets/group-turkish-getup-class.jpg?format=webp&w=1920";
import groupKettlebellTraining from "@/assets/group-kettlebell-training.jpg?format=webp&w=768";
import davidCoachingForm from "@/assets/david-coaching-form.jpg?format=webp&w=768";
import proofStrip1 from "@/assets/community-plank-rows-kettlebells-new.jpg?format=webp&w=768";
import proofStrip2 from "@/assets/members-overhead-press-group.jpg?format=webp&w=768";
import proofStrip3 from "@/assets/studio-large-group.jpg?format=webp&w=768";
import proofStrip4 from "@/assets/members-kettlebell-rack-hold.jpg?format=webp&w=768";

const serviceSchema = {
  "@context": "https://schema.org",
  "@type": "Service",
  "name": "2-Class Intro Experience — Beginner Strength & Mobility in West Ashley",
  "description": "Try 2 coach-led strength and mobility classes free over 30 days at Drake Fitness in West Ashley, Charleston, SC. Small classes, joint-friendly coaching, no card required.",
  "provider": localBusinessSchema,
  "areaServed": [
    { "@type": "Place", "name": "West Ashley, Charleston, SC" },
    { "@type": "Place", "name": "Avondale, Charleston, SC" },
    { "@type": "City", "name": "Charleston", "containedInPlace": { "@type": "State", "name": "South Carolina" } }
  ],
  "availableAtOrFrom": {
    "@type": "Place",
    "address": { "@type": "PostalAddress", ...STUDIO_LOCATION }
  },
  "serviceType": ["Strength & Mobility Training", "Small Group Coaching"],
  "offers": {
    "@type": "Offer",
    "price": "0",
    "priceCurrency": "USD",
    "description": "2 free classes over 30 days"
  }
};


const whatYoullExperience = [
  { icon: User, title: "Coach-Led Sessions", description: "Every class is guided by David and our coaching team — you're never left to figure it out on your own." },
  { icon: Dumbbell, title: "Mobility & Movement", description: "We fix how you move before adding weight — joints, posture, and range of motion come first." },
  { icon: Dumbbell, title: "Strength Basics", description: "Introduction to functional movements like squats, hinges, carries, and presses." },
  { icon: Heart, title: "Confidence Building", description: "By the end of your 2 classes, you'll know you can do this — and you'll want to keep going." }
];

const whoItsFor = [
  "New to strength training",
  "Restarting after time off",
  "Over 30 and need smarter training",
  "Tired of being sore for days",
  "Looking for guidance, not a generic workout app",
  "Experienced but want coaching that matches your level"
];

const whatsIncluded = [
  "2 free classes over 30 days",
  "Strength & Mobility classes (KB Strong) — Mon/Wed/Fri 8am & 11am, Wed 6:45am, Thu 6pm",
  "Coach-guided introduction",
  "Mobility-focused, joint-friendly workouts",
  "Small group environment",
  "No pressure to \"keep up\""
];

const firstVisitFaqs = [
  { q: "What if I haven't worked out in months — or years?", a: "That's who we built this for. Every movement is coached and scaled to your current strength and mobility, so nobody is left behind." },
  { q: "What should I wear and bring?", a: "Comfortable athletic clothes, flat sneakers and a water bottle. We provide all the equipment and the coaching." },
  { q: "Where is the studio?", a: `${STUDIO_ADDRESS} — in West Ashley, near Avondale.` },
  { q: "Is there any obligation after 2 classes?", a: "None. No card, no contract, no automatic charges. If you love it, your first month of unlimited classes is $125 (50% off)." },
];

export default function ResetWeekCharleston() {
  return (
    <>
      <SEO
        title="Try 2 Classes Free — Beginner Strength & Mobility | West Ashley, Charleston"
        description="Start strength training without intimidation or joint pain. Try 2 coach-led strength & mobility classes free at Drake Fitness in West Ashley. No card required."
        canonical="https://www.drake.fitness/try-free-charleston"
      />
      <StructuredData data={serviceSchema} />

      {/* Hero Section */}
      <section className="relative min-h-[80vh] flex items-center">
        <div className="absolute inset-0">
          <OptimizedImage
            src={heroGroupClass}
            alt="Group strength training class at Drake Fitness in Charleston"
            className="w-full h-full"
            priority
            transparent
            hideLoadingPlaceholder
          />
          <div className="absolute inset-0 bg-black/20" />
        </div>
        <div className="container mx-auto px-4 relative z-10 py-20 md:py-28 text-center">
          <AnimatedSection animation="fadeInUp">
            <div className="max-w-4xl mx-auto">
              <p className="text-accent text-xs sm:text-sm font-bold uppercase tracking-[0.2em] mb-4 drop-shadow-[0_1px_3px_rgba(0,0,0,0.7)]">West Ashley · Charleston, SC</p>
              <h1 className="font-hero text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold mb-6 leading-tight text-primary-foreground uppercase tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
                Try 2 Classes Free<br className="hidden sm:block" />
                <span className="text-accent drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">Smarter Strength & Mobility</span>
              </h1>
              <p className="text-lg md:text-xl lg:text-2xl text-primary-foreground/90 mb-8 md:mb-10 leading-relaxed max-w-3xl mx-auto drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]">
                For anyone restarting after time off, working around stiff joints or past injuries, or wanting a coach who actually watches your form — not a crowded gym.
              </p>
              <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90 px-6 md:px-12 py-4 md:py-6 text-base md:text-xl font-bold uppercase tracking-wide whitespace-normal text-center">
                 <a href={buildPunchPassUrl(INTRO_URL, 'reset-week-hero')} target="_blank" rel="noopener noreferrer" onClick={() => trackPunchPassClick('reset-week-hero')}>
                  Claim Your Free Classes
                  <ArrowRight className="ml-2 h-5 w-5 flex-shrink-0" />
                </a>
              </Button>
              <p className="text-white/80 text-sm mt-4 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]">No credit card required · Small classes (8–12 people) · {STUDIO_LOCATION.streetAddress}</p>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* How It Works Steps */}
      <section className="py-12 md:py-16 bg-muted border-b border-border">
        <div className="container mx-auto px-4">
          <p className="text-center text-xs uppercase tracking-widest text-muted-foreground font-bold mb-8">How It Works</p>

          {/* Desktop: horizontal stepper with connector line */}
          <div className="hidden md:block max-w-4xl mx-auto">
            <div className="relative grid grid-cols-3 gap-6">
              {/* Connector line behind circles */}
              <div className="absolute top-7 left-[16.67%] right-[16.67%] h-px bg-border z-0" />

              {[
                { step: "1", title: "Claim Your Free Pass", desc: "Sign up in 30 seconds — no card required", hasClaimLink: true },
                { step: "2", title: "Pick Your Class", desc: "Strength & Mobility classes (KB Strong) — Mon/Wed/Fri 8am & 11am, Wed 6:45am, Thu 6pm", hasScheduleLink: true },
                { step: "3", title: "Sign Up & Show Up", desc: "We handle the rest — coaching, form, and encouragement. Questions? Call or text (843) 817-5420", hasClaimLink: true }
              ].map((item) => (
                <div key={item.step} className="flex flex-col items-center text-center">
                  <div className="relative z-10 w-14 h-14 bg-primary rounded-full flex items-center justify-center text-primary-foreground font-bold text-2xl shadow-lg">
                    {item.step}
                  </div>
                  <h3 className="font-bold text-xl mt-4 mb-1">{item.title}</h3>
                  <p className="text-muted-foreground text-base">{item.desc}</p>
                  {item.hasClaimLink && (
                     <a href={buildPunchPassUrl(INTRO_URL, 'reset-week-step-claim')} target="_blank" rel="noopener noreferrer" className="text-accent underline text-sm mt-1 inline-block hover:text-accent/80 transition-colors" onClick={() => trackPunchPassClick('reset-week-step-claim')}>Claim your pass</a>
                  )}
                  {item.hasScheduleLink && (
                    <Link to="/schedule" className="text-accent underline text-sm mt-1 inline-block hover:text-accent/80 transition-colors">View full schedule</Link>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Mobile: vertical timeline */}
          <div className="md:hidden max-w-sm mx-auto">
            <div className="relative flex flex-col gap-8">
              {/* Vertical connector line */}
              <div className="absolute left-7 top-14 bottom-14 w-px bg-border z-0" />

              {[
                { step: "1", title: "Claim Your Free Pass", desc: "Sign up in 30 seconds — no card required", hasClaimLink: true },
                { step: "2", title: "Pick Your Class", desc: "Strength & Mobility classes (KB Strong) — Mon/Wed/Fri 8am & 11am, Wed 6:45am, Thu 6pm", hasScheduleLink: true },
                { step: "3", title: "Sign Up & Show Up", desc: "We handle the rest — coaching, form, and encouragement. Questions? Call or text (843) 817-5420", hasClaimLink: true }
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-4">
                  <div className="relative z-10 flex-shrink-0 w-14 h-14 bg-primary rounded-full flex items-center justify-center text-primary-foreground font-bold text-2xl shadow-lg">
                    {item.step}
                  </div>
                  <div className="pt-2">
                    <h3 className="font-bold text-lg mb-1">{item.title}</h3>
                    <p className="text-muted-foreground text-base">{item.desc}</p>
                    {item.hasClaimLink && (
                      <a href={buildPunchPassUrl(INTRO_URL, 'reset-week-step-claim')} target="_blank" rel="noopener noreferrer" className="text-accent underline text-sm mt-1 inline-block hover:text-accent/80 transition-colors" onClick={() => trackPunchPassClick('reset-week-step-claim')}>Claim your pass</a>
                    )}
                    {item.hasScheduleLink && (
                      <Link to="/schedule" className="text-accent underline text-sm mt-1 inline-block hover:text-accent/80 transition-colors">View full schedule</Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>


      {/* Experience Section */}
      <section className="py-12 md:py-16 lg:py-20 lg:pb-28 bg-background overflow-x-clip">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-12 lg:gap-16 items-center max-w-7xl mx-auto">
            <AnimatedSection animation="fadeInUp">
              <div>
                <span className="section-eyebrow text-primary">WHAT YOU'LL EXPERIENCE</span>
                <h2 className="font-hero text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold mb-6 md:mb-8 uppercase leading-tight">
                  2 Classes That Prepare You<br className="hidden sm:block" />
                  <span className="text-primary">For Real Results</span>
                </h2>

                <div className="space-y-4 md:space-y-6">
                  {whatYoullExperience.map((item, index) => (
                    <div key={index} className="flex items-start gap-3 md:gap-4">
                      <div className="flex-shrink-0 w-10 h-10 md:w-12 md:h-12 bg-accent rounded-lg flex items-center justify-center">
                        <item.icon className="text-accent-foreground h-5 w-5 md:h-6 md:w-6" />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg md:text-xl mb-1">{item.title}</h3>
                        <p className="text-muted-foreground text-sm md:text-base">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </AnimatedSection>

            <AnimatedSection animation="fadeInUp" delay={0.1} className="overflow-visible">
              <div className="relative overflow-visible">
                <div className="h-[350px] sm:h-[450px] md:h-[500px] lg:h-[600px] rounded-2xl overflow-hidden shadow-2xl">
                  <OptimizedImage
                    src={groupKettlebellTraining}
                    alt="Small group training session with coach"
                    className="w-full h-full"
                  />
                </div>
                <div className="lg:absolute lg:-bottom-6 lg:-left-6 mt-6 lg:mt-0 bg-primary text-primary-foreground p-5 md:p-8 rounded-xl shadow-card max-w-sm mx-auto lg:mx-0">
                  <p className="font-hero text-xl md:text-2xl font-bold mb-2 uppercase">Your Foundation</p>
                  <p className="text-primary-foreground/80 text-sm md:text-base">Build the movement patterns that will carry you for years.</p>
                </div>
              </div>
            </AnimatedSection>
          </div>
        </div>
      </section>

      {/* Who It's For Section */}
      <section className="py-12 md:py-16 lg:py-20 bg-primary text-primary-foreground">
        <div className="container mx-auto px-4">
          <AnimatedSection animation="fadeInUp">
            <div className="max-w-3xl mx-auto text-center mb-8 md:mb-10">
              <span className="text-accent font-bold uppercase tracking-wider text-sm mb-2 block">WHO IT'S FOR</span>
              <h2 className="font-hero text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold mb-6 md:mb-8 uppercase">
                This Is For You If...
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4 text-left max-w-2xl mx-auto">
                {whoItsFor.map((item, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <Check className="text-accent h-5 w-5 flex-shrink-0" />
                    <p className="text-primary-foreground/90 text-base md:text-lg">{item}</p>
                  </div>
                ))}
              </div>
            </div>
          </AnimatedSection>

          <AnimatedSection animation="fadeInUp" delay={0.1}>
            <div className="text-center">
              <div className="bg-accent/20 border-2 border-accent p-5 md:p-8 rounded-2xl max-w-2xl mx-auto">
                <p className="text-base md:text-xl font-semibold mb-2 break-words leading-relaxed">
                  "I have had 3 lower back surgeries - was in constant pain... David and his team helped me get back to working out consistently and build strength. I am forever grateful for this place - it truly changed my life!"
                </p>
                <p className="text-primary-foreground/80 text-sm md:text-base">— Caitlin P., Verified Google Review</p>
              </div>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* Proof Strip */}
      <section className="py-8 md:py-12 bg-background">
        <div className="container mx-auto px-4">
          <AnimatedSection animation="fadeInUp">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 max-w-7xl mx-auto">
              {[
                { src: proofStrip1, alt: "Group plank rows with kettlebells at Drake Fitness" },
                { src: proofStrip2, alt: "Members doing overhead press in group class" },
                { src: proofStrip3, alt: "Large group training session at Drake Fitness studio" },
                { src: proofStrip4, alt: "Members holding kettlebells in rack position" },
              ].map((img, i) => (
                <div key={i} className="rounded-lg overflow-hidden">
                  <OptimizedImage
                    src={img.src}
                    alt={img.alt}
                    aspectRatio="square"
                    className="w-full"
                  />
                </div>
              ))}
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* First Visit Questions */}
      <section className="py-12 md:py-16 lg:py-20 bg-muted border-t border-border">
        <div className="container mx-auto px-4">
          <AnimatedSection animation="fadeInUp">
            <div className="text-center mb-8 md:mb-12">
              <span className="section-eyebrow text-primary">BEFORE YOUR FIRST CLASS</span>
              <h2 className="font-hero text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold uppercase leading-tight">First Visit Questions</h2>
            </div>
          </AnimatedSection>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 max-w-5xl mx-auto">
            {firstVisitFaqs.map((faq, i) => (
              <AnimatedSection key={faq.q} animation="fadeInUp" delay={i * 0.05}>
                <div className="h-full bg-card text-card-foreground rounded-xl p-5 md:p-6 shadow-card border border-border">
                  <h3 className="font-heading font-bold text-base md:text-lg mb-2">{faq.q}</h3>
                  <p className="text-muted-foreground text-sm md:text-base leading-relaxed">{faq.a}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-12 md:py-16 lg:py-24 bg-primary text-primary-foreground">
        <div className="container mx-auto px-4">
          <AnimatedSection animation="fadeInUp">
            <div className="text-center mb-8 md:mb-12 max-w-4xl mx-auto">
              <h2 className="font-hero text-2xl sm:text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-bold mb-4 md:mb-6 uppercase leading-tight">
                Ready to Start the Right Way?
              </h2>
              <p className="text-lg md:text-xl lg:text-2xl text-primary-foreground/90 mb-3 md:mb-4 leading-relaxed">
                The 2-Class Intro gives you the foundation, confidence, and clarity you need to succeed.
              </p>
              <p className="text-base md:text-lg text-primary-foreground/70 mb-8 md:mb-10">
                No pressure. No intimidation. Just smart, guided training.
              </p>
            </div>
          </AnimatedSection>

          <AnimatedSection animation="fadeInUp" delay={0.1}>
            <div className="bg-background rounded-2xl p-5 sm:p-8 md:p-10 lg:p-12 shadow-card max-w-4xl mx-auto">
              <div className="text-center mb-6 md:mb-8">
                <h3 className="font-hero text-xl sm:text-2xl md:text-3xl font-bold text-foreground mb-3 md:mb-4 uppercase">What's Included — Free</h3>
                <div className="h-1 w-16 md:w-24 bg-accent mx-auto mb-4 md:mb-6"></div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-8 md:mb-10">
                {whatsIncluded.map((item, index) => (
                  <div key={index} className="flex items-start gap-3">
                    <Check className="text-primary h-5 w-5 md:h-6 md:w-6 mt-0.5 flex-shrink-0" />
                    <p className="text-muted-foreground text-base md:text-lg">{item}</p>
                  </div>
                ))}
              </div>

              <div className="text-center">
                <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90 px-6 md:px-12 py-4 md:py-6 text-base md:text-xl font-bold uppercase tracking-wide whitespace-normal">
                  <a href={buildPunchPassUrl(INTRO_URL, 'reset-week-bottom-cta')} target="_blank" rel="noopener noreferrer" onClick={() => trackPunchPassClick('reset-week-bottom-cta')}>
                    <ArrowRight className="mr-2 h-5 w-5 flex-shrink-0" />
                    Claim 2 Free Classes
                  </a>
                </Button>
                <p className="text-muted-foreground text-xs md:text-sm mt-4">Available spots are limited to maintain small group sizes</p>
                <p className="text-primary font-semibold text-sm mt-2">Love it? Get your first month of unlimited classes for just $125 when you join within 7 days</p>
              </div>
            </div>
          </AnimatedSection>

          <AnimatedSection animation="fadeInUp" delay={0.2}>
            <div className="mt-12 text-center">
              <p className="text-primary-foreground/80 text-lg mb-2">Questions about the Intro Experience?</p>
              <Link to="/contact" className="text-accent font-semibold underline hover:text-accent/80 transition-colors">
                Contact us — we're here to help
              </Link>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* Local Trust Section */}
      <section className="py-16 bg-background border-t border-border">
        <div className="container mx-auto px-4">
          <AnimatedSection animation="fadeInUp">
            <div className="text-center mb-12">
              <h3 className="font-hero text-2xl font-bold mb-2 uppercase">Proudly Serving Charleston</h3>
              <p className="text-muted-foreground">West Ashley | Avondale | James Island | Downtown Charleston | Johns Island</p>
            </div>
          </AnimatedSection>

          <AnimatedSection animation="fadeInUp" delay={0.1}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 items-center justify-items-center text-center">
              <div>
                <div className="text-4xl font-hero font-bold text-primary mb-2">{TRUST_STATS.charlestoniansHelped}</div>
                <p className="text-muted-foreground text-sm">Charlestonians Helped</p>
              </div>
              <div>
                <div className="text-4xl font-hero font-bold text-primary mb-2">5★</div>
                <p className="text-muted-foreground text-sm">Google Rating ({TRUST_STATS.googleReviewCount} Reviews)</p>
              </div>
              <div>
                <div className="text-4xl font-hero font-bold text-primary mb-2">{TRUST_STATS.yearsExperience}</div>
                <p className="text-muted-foreground text-sm">Years Experience</p>
              </div>
              <div>
                <div className="text-4xl font-hero font-bold text-primary mb-2">100%</div>
                <p className="text-muted-foreground text-sm">Coach-Led Sessions</p>
              </div>
            </div>
          </AnimatedSection>
        </div>
      </section>
    </>
  );
}
