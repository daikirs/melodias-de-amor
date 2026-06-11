import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface GeneratePreviewRequest {
  leadId: string;
  lyrics: {
    intro: string;
    verso1: string;
    verso2: string;
    refrao: string;
    ponte: string;
    outro: string;
    title: string;
  };
  genre: string;
  voiceType: string;
  targetName: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const kieApiKey = Deno.env.get("KIE_AI_API_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!kieApiKey || !supabaseUrl || !supabaseServiceKey) {
      throw new Error("Variáveis de ambiente não configuradas (KIE_AI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)");
    }

    const { leadId, lyrics, genre, voiceType, targetName } = await req.json() as GeneratePreviewRequest;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const style = `${genre}, ${voiceType.toLowerCase()}`;
    const prompt = `[Intro]\n${lyrics.intro}\n\n[Verso 1]\n${lyrics.verso1}\n\n[Verso 2]\n${lyrics.verso2}\n\n[Refrão]\n${lyrics.refrao}\n\n[Ponte]\n${lyrics.ponte}\n\n[Outro]\n${lyrics.outro}`;

    const callbackUrl = `${supabaseUrl}/functions/v1/suno-webhook-preview`;

    const response = await fetch("https://api.kie.ai/api/v1/generate", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${kieApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        style,
        title: lyrics.title,
        customMode: true,
        instrumental: false,
        model: "V5_5",
        callBackUrl: callbackUrl,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(`Erro na API Kie.ai: ${data.message || JSON.stringify(data)}`);
    }

    const taskId = data.data?.taskId || data.taskId;

    if (!taskId) {
      throw new Error("TaskId não retornado pela API Kie.ai");
    }

    await supabase
      .from("leads")
      .update({ 
        kie_task_id_preview: taskId,
        status: "generating_preview"
      })
      .eq("id", leadId);

    return new Response(
      JSON.stringify({ taskId, status: "generating_preview" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Erro em gerar-musica-preview:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});