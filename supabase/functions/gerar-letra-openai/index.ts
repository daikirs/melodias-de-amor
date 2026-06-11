import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface GenerateLyricsRequest {
  targetName: string;
  relationship: string;
  qualities: string;
  unforgettableMoments: string;
  occasion: string;
  genre: string;
  voiceType: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const openaiApiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openaiApiKey) {
      throw new Error("OPENAI_API_KEY não configurada no Supabase");
    }

    const { targetName, relationship, qualities, unforgettableMoments, occasion, genre, voiceType } = await req.json() as GenerateLyricsRequest;

    const prompt = `Escreva uma letra de música de amor em português no gênero ${genre} para ${targetName}.

Contexto:
- Relação: ${relationship}
- Qualidades: ${qualities}
- Momentos inesquecíveis: ${unforgettableMoments}
- Ocasião: ${occasion}
- Tipo de voz: ${voiceType}

Estruture a letra EXATAMENTE neste formato (inclua os colchetes):
[Intro]
(Descrição instrumental breve)

[Verso 1]
(4-6 linhas)

[Verso 2]
(4-6 linhas)

[Refrão]
(4-6 linhas, deve ser o ponto alto emocional)

[Ponte]
(2-4 linhas, transição emocional)

[Outro]
(Descrição instrumental final + última frase)

Regras:
- Tom romântico, poético e emotivo
- Use rimas naturais em português
- Inclua o nome "${targetName}" pelo menos 2 vezes
- Referencie qualidades e momentos específicos
- Mantenha cada seção concisa`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${openaiApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: "Você é um compositor de músicas românticas em português, especialista em criar letras personalizadas e emocionantes." },
          { role: "user", content: prompt },
        ],
        temperature: 0.8,
        max_tokens: 1500,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(`Erro OpenAI: ${data.error?.message || JSON.stringify(data)}`);
    }

    const lyricsText = data.choices?.[0]?.message?.content?.trim();

    if (!lyricsText) {
      throw new Error("Resposta vazia da OpenAI");
    }

    // Parse structured lyrics
    const parseSection = (label: string) => {
      const regex = new RegExp(`\\[${label}\\]([\\s\\S]*?)(?=\\[|$)`, "i");
      const match = lyricsText.match(regex);
      return match?.[1]?.trim() || "";
    };

    const lyrics = {
      title: `Melodia para ${targetName}`,
      intro: parseSection("Intro"),
      verso1: parseSection("Verso 1"),
      verso2: parseSection("Verso 2"),
      refrao: parseSection("Refrão"),
      ponte: parseSection("Ponte"),
      outro: parseSection("Outro"),
    };

    // Fallback se parsing falhar
    if (!lyrics.verso1 && !lyrics.refrao) {
      return new Response(
        JSON.stringify({ error: "Falha ao parsear letra", raw: lyricsText }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ lyrics }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Erro em gerar-letra-openai:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});