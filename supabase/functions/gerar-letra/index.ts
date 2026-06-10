import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { GoogleGenAI } from "npm:@google/genai@^1.0.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { targetName, relationship, qualities, unforgettableMoments, occasion, genre, voiceType } = await req.json();

    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY não configurada no Supabase");
    }

    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Escreva uma letra de música de amor em português no gênero ${genre} para ${targetName}.

Contexto:
- Relação: ${relationship}
- Qualidades: ${qualities}
- Momentos inesquecíveis: ${unforgettableMoments}
- Ocasião: ${occasion}
- Tipo de voz: ${voiceType}

Estruture a letra com: [Intro], [Verso 1], [Verso 2], [Refrão], [Ponte], [Outro].
Tom romântico, poético e emotivo. Use rimas naturais em português.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    return new Response(
      JSON.stringify({ lyrics: response.text }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});