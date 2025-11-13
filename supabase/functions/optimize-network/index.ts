import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { networkElements, coverageArea, subscribers } = await req.json();
    
    console.log('Optimization request:', { 
      elementCount: networkElements?.length,
      coverageArea,
      subscribers
    });

    const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY not configured');
    }

    // Build context for AI
    const networkSummary = networkElements.map((el: any) => ({
      type: el.type,
      equipment: el.equipment.name,
      connections: el.connections.length,
      specs: {
        txPower: el.equipment.txPower,
        rxSensitivity: el.equipment.rxSensitivity,
        ports: el.equipment.ports,
        ratio: el.equipment.ratio,
        insertionLoss: el.equipment.insertionLoss
      }
    }));

    const prompt = `You are a GPON network optimization expert. Analyze this fiber optic network design and provide optimization suggestions.

Network Details:
- Elements: ${JSON.stringify(networkSummary, null, 2)}
- Coverage Area: ${coverageArea || 'Not specified'} km²
- Target Subscribers: ${subscribers || 'Not specified'}

Provide optimization suggestions focusing on:
1. Splitter ratio optimization (recommend 1:8, 1:16, 1:32 based on subscriber density)
2. Power budget efficiency (ensure adequate signal levels)
3. Network topology improvements (star, tree, ring configurations)
4. Equipment placement and fiber path recommendations
5. Cost optimization while maintaining performance

Format your response as JSON with this structure:
{
  "recommendations": [
    {
      "category": "Splitter Optimization|Power Budget|Topology|Equipment|Cost",
      "priority": "high|medium|low",
      "description": "Detailed recommendation",
      "reasoning": "Technical explanation",
      "expectedImprovement": "Quantified benefit"
    }
  ],
  "summary": "Overall network assessment and key improvements"
}`;

    console.log('Calling AI gateway...');
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: 'You are a GPON fiber optic network optimization expert. Always respond with valid JSON.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('AI Gateway error:', response.status, errorText);
      
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: 'Rate limit exceeded. Please try again in a moment.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: 'AI credits depleted. Please add credits to continue.' }),
          { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      
      throw new Error(`AI Gateway error: ${response.status}`);
    }

    const data = await response.json();
    console.log('AI response received');
    
    const aiResponse = data.choices[0].message.content;
    
    // Parse JSON response
    let optimizationData;
    try {
      // Extract JSON from markdown code blocks if present
      const jsonMatch = aiResponse.match(/```json\n([\s\S]*?)\n```/) || 
                       aiResponse.match(/```\n([\s\S]*?)\n```/);
      const jsonStr = jsonMatch ? jsonMatch[1] : aiResponse;
      optimizationData = JSON.parse(jsonStr);
    } catch (e) {
      console.error('Failed to parse AI response as JSON:', e);
      // Fallback: create structured response from text
      optimizationData = {
        recommendations: [{
          category: 'General',
          priority: 'medium',
          description: aiResponse,
          reasoning: 'AI analysis provided',
          expectedImprovement: 'See description'
        }],
        summary: 'Optimization suggestions generated'
      };
    }

    console.log('Optimization complete');
    return new Response(
      JSON.stringify(optimizationData),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in optimize-network:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        details: 'Check edge function logs for more information'
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
