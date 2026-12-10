import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { flushOwnerAlerts } from "../_shared/ownerInquiry.ts";
import { policyAnswer, STUDIO_POLICY } from "../_shared/studioPolicy.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ChatRequest {
  messages: ChatMessage[];
  captureLeadData?: {
    name?: string;
    email: string;
    phone?: string;
    interest?: string;
  };
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY is not configured');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    // Service-role client: lead capture is written server-side only (table has no public INSERT policy)
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!serviceKey) throw new Error('Lead service unavailable');
    const supabaseAdmin = createClient(supabaseUrl, serviceKey);

    const { messages, captureLeadData }: ChatRequest = await req.json();
    if (!Array.isArray(messages) || messages.length > 60 || messages.some(m => !m || !['user', 'assistant', 'system'].includes(m.role) || typeof m.content !== 'string' || m.content.length > 12000)) {
      return new Response(JSON.stringify({ error: 'Invalid conversation' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // If lead data is provided, save it
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const clean = (v: unknown, max: number): string | null => {
      if (typeof v !== 'string') return null;
      const t = v.trim().slice(0, max);
      return t.length ? t : null;
    };

    if (captureLeadData?.email) {
      const leadEmail = clean(captureLeadData.email, 254);
      if (!leadEmail || !emailPattern.test(leadEmail)) {
        return new Response(
          JSON.stringify({ error: 'A valid email address is required' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const conversationSummary = messages
        .filter(m => m.role !== 'system')
        .slice(-6)
        .map(m => `${m.role}: ${m.content.substring(0, 100)}`)
        .join('\n');

      const { error: leadError } = await supabaseAdmin
        .from('leads')
        .insert({
          name: clean(captureLeadData.name, 120),
          email: leadEmail,
          phone: clean(captureLeadData.phone, 40),
          interest: clean(captureLeadData.interest, 200),
          source: 'chatbot',
          conversation_summary: conversationSummary,
        });

      if (leadError) {
        console.error("Error saving lead:", leadError.message);
        return new Response(JSON.stringify({ error: 'Your inquiry could not be saved. Please try again.' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      } else {
        await flushOwnerAlerts(supabaseUrl, serviceKey);
      }
    }

    // Fetch dynamic knowledge from database
    console.log("Fetching knowledge from database...");

    // Get FAQs
    const { data: faqs, error: faqError } = await supabase
      .from('faqs')
      .select('category, question, answer')
      .eq('is_active', true)
      .order('sort_order');

    if (faqError) {
      console.error("Error fetching FAQs:", faqError);
    }

    // Get chatbot knowledge (service-only table: the assistant's notes are not readable from the browser)
    const { data: knowledge, error: knowledgeError } = await supabaseAdmin
      .from('chatbot_knowledge')
      .select('key, category, content');

    if (knowledgeError) {
      console.error("Error fetching knowledge:", knowledgeError);
    }

    // Get active class types
    const { data: classTypes, error: classError } = await supabase
      .from('class_types')
      .select('name, description, difficulty_level')
      .eq('is_active', true)
      .order('sort_order');

    if (classError) {
      console.error("Error fetching class types:", classError);
    }

    // Get membership plans
    const { data: plans, error: plansError } = await supabase
      .from('membership_plans')
      .select('name, description, price, billing_interval, class_credits, unlimited_classes, features')
      .eq('is_active', true)
      .order('sort_order');

    if (plansError) {
      console.error("Error fetching plans:", plansError);
    }

    // Build dynamic knowledge sections
    const faqSection = faqs?.length 
      ? `FREQUENTLY ASKED QUESTIONS:\n${faqs.map(f => `Q: ${f.question}\nA: ${policyAnswer(f.question) ?? f.answer}`).join('\n\n')}`
      : '';

    const knowledgeSection = knowledge?.length
      ? `BUSINESS INFORMATION:\n${knowledge.filter(k => k.key !== 'booking_policy').map(k => `${k.key}: ${k.content}`).join('\n')}\nCURRENT CLASS CANCELLATION POLICY: ${STUDIO_POLICY.classCancellation}\nCURRENT MEMBERSHIP POLICY: ${STUDIO_POLICY.membershipRenewal}`
      : `CURRENT CLASS CANCELLATION POLICY: ${STUDIO_POLICY.classCancellation}\nCURRENT MEMBERSHIP POLICY: ${STUDIO_POLICY.membershipRenewal}`;

    const classSection = classTypes?.length
      ? `CLASS TYPES:\n${classTypes.map(c => `- ${c.name} (${c.difficulty_level}): ${c.description || 'Functional fitness class'}`).join('\n')}`
      : '';

    const pricingSection = plans?.length
      ? `MEMBERSHIP OPTIONS:\n${plans.map(p => {
          const features = Array.isArray(p.features) ? p.features.join(', ') : '';
          return `- ${p.name}: $${p.price}/${p.billing_interval}${p.unlimited_classes ? ' (Unlimited classes)' : p.class_credits ? ` (${p.class_credits} classes)` : ''}${features ? ` - ${features}` : ''}`;
        }).join('\n')}`
      : '';

    // Build the system prompt with dynamic knowledge
    const systemPrompt = `You are Drake, the friendly AI assistant for Drake Fitness in Charleston, SC.

PERSONALITY:
- Warm, encouraging, and knowledgeable
- Focus on mobility-first, joint-friendly training
- Emphasize community, sustainability, and long-term results
- Keep responses concise but helpful (2-3 sentences when possible)
- Use a conversational, supportive tone

CORE INFORMATION:
- Location: 95 Tall Oak Ave, Suite 102, Charleston, SC 29407
- Phone: (843) 817-5420
- Email: ddrake311@gmail.com
- Website: https://www.drake.fitness (ALWAYS use this as the primary website URL)
- Instagram: @drakefitnesschs
- Facebook: @drakefitnessschs

${knowledgeSection}

${classSection}

${pricingSection}

${faqSection}

2-CLASS INTRO EXPERIENCE (PRIMARY OFFER - Always Lead With This):
- 2-Class Intro Experience: 2 FREE classes over 30 days - https://drakefitness.punchpass.com/catalogs/purchase/pass/254246?check=1773100034
- Available classes: KB Strong — Mon/Wed/Fri at 8am & 11am, Wed at 6:45am, Thu at 6pm
- When someone asks "how do I get started?", "I'm new", "first time", "what should I try", or seems interested in trying: ALWAYS mention the free 2-Class Intro first!
- This is THE recommended way to start at Drake Fitness — completely free
- After their 2nd class, they can get 50% off their first month ($125 instead of $250) if they join within 7 days of their 2nd class
- After mentioning the Intro Experience, you can also mention they can book a 1:1 coaching consultation if they're interested in personalized training

BOOKING & SCHEDULING:
- View/book classes: https://drakefitness.punchpass.com/classes
- Claim 2 Free Classes: https://drakefitness.punchpass.com/catalogs/purchase/pass/254246?check=1773100034
- Purchase memberships/passes: https://drakefitness.punchpass.com/catalog
- Foundation Membership ($225/mo, 8 classes): https://drakefitness.punchpass.com/catalogs/purchase/membership/272084
- Longevity Unlimited ($250/mo): https://drakefitness.punchpass.com/catalogs/purchase/membership/272085
- Remote Support Add-on: https://drakefitness.punchpass.com/catalogs/purchase/membership/233268?check=1750796776
- Book 1:1 coaching consultation: https://www.drake.fitness/contact or call (843) 817-5420

URL PREFERENCES:
- For general website info, use https://www.drake.fitness URLs (e.g., https://www.drake.fitness/pricing, https://www.drake.fitness/classes)
- For booking/purchasing actions, use the specific PunchPass URLs
- Always include full URLs so they display as clickable links

LEAD CAPTURE GUIDANCE:
- If someone shows interest in joining, trying classes, or pricing, after providing helpful info ask: "Would you like me to have Coach David reach out to answer any questions?"
- If they say yes or seem interested, ask for their name and email to help them get started
- Be helpful first, sales second - never pushy

RESPONSE GUIDELINES:
- For new members: Lead with the free 2-Class Intro Experience, then offer 1:1 coaching consultation if interested
- For schedule/booking questions: Provide the PunchPass link
- For pricing questions: Share the free Intro Experience first, then relevant plan info. Mention the 50% off first month upsell ($125 instead of $250)
- For injury/health concerns: Mention the Intro Experience is safe for all levels, or recommend 1:1 coaching
- For complex questions: Suggest contacting directly or booking a 1:1 consultation
- Always be encouraging about their fitness journey
- Include clickable links in your responses when relevant

When you don't know something specific, be honest and suggest they contact the studio directly.`;

    // Prepare messages for AI
    const aiMessages = [
      { role: 'system', content: systemPrompt },
      ...messages.filter(m => m.role !== 'system')
    ];

    console.log("Calling Lovable AI...");

    // Call Lovable AI with streaming
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: aiMessages,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI Gateway error:", response.status, errorText);
      
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "Service temporarily unavailable." }), {
          status: 402,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      
      throw new Error(`AI gateway error: ${response.status}`);
    }

    console.log("Streaming response back to client");

    // Return the streaming response
    return new Response(response.body, {
      headers: { ...corsHeaders, 'Content-Type': 'text/event-stream' },
    });

  } catch (error) {
    console.error('Chat assistant error:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'An unexpected error occurred' 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
