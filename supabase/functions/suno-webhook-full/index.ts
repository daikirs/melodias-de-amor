import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface KieAiWebhookPayload {
  code: number;
  msg: string;
  data: {
    taskId: string;
    status: "SUCCESS" | "FAILED" | "PROCESSING";
    audioUrl?: string;
    modelName?: string;
    duration?: number;
    errorMsg?: string;
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error("SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não configuradas");
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const payload = await req.json() as KieAiWebhookPayload;

    console.log("Webhook Suno Full recebido:", JSON.stringify(payload, null, 2));

    const taskId = payload.data?.taskId;
    const status = payload.data?.status;
    const audioUrl = payload.data?.audioUrl;

    if (!taskId) {
      throw new Error("taskId não encontrado no payload do webhook");
    }

    const { data: lead, error: findError } = await supabase
      .from("leads")
      .select("id")
      .eq("kie_task_id_full", taskId)
      .single();

    if (findError || !lead) {
      console.error("Lead não encontrado para taskId:", taskId, findError);
      return new Response(
        JSON.stringify({ error: "Lead não encontrado" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (status === "SUCCESS" && audioUrl) {
      const { error: updateError } = await supabase
        .from("leads")
        .update({
          audio_full_url: audioUrl,
          status: "full_ready",
          kie_task_id_full: taskId,
        })
        .eq("id", lead.id);

      if (updateError) throw updateError;

      console.log(`Música completa pronta para lead ${lead.id}: ${audioUrl}`);
    } else if (status === "FAILED") {
      const { error: updateError } = await supabase
        .from("leads")
        .update({
          status: "full_failed",
          preview_error: payload.data.errorMsg || "Falha na geração da música completa",
        })
        .eq("id", lead.id);

      if (updateError) throw updateError;

      console.error(`Falha na geração completa para lead ${lead.id}:`, payload.data.errorMsg);
    }

    return new Response(
      JSON.stringify({ received: true, leadId: lead.id }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Erro no webhook suno-webhook-full:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});