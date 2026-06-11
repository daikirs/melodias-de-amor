import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PaymentWebhookPayload {
  // MercadoPago exemplo
  action?: string;
  api_version?: string;
  data?: {
    id: string;
  };
  type?: string;
  // Ou genérico
  order_id?: string;
  status?: "approved" | "paid" | "rejected" | "pending";
  external_reference?: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const kieApiKey = Deno.env.get("KIE_AI_API_KEY");

    if (!supabaseUrl || !supabaseServiceKey || !kieApiKey) {
      throw new Error("Variáveis de ambiente não configuradas");
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const payload = await req.json() as PaymentWebhookPayload;

    console.log("Payment webhook recebido:", JSON.stringify(payload, null, 2));

    // Extrair order_id/lead_id do payload (suporta MercadoPago e genérico)
    const leadId = payload.data?.id || payload.order_id || payload.external_reference;

    if (!leadId) {
      throw new Error("leadId/order_id não encontrado no payload");
    }

    // Verificar status de pagamento (MercadoPago: "approved", genérico: "paid"/"approved")
    const paymentStatus = payload.status || (payload.action === "payment.updated" ? "approved" : "pending");
    
    if (paymentStatus !== "approved" && paymentStatus !== "paid") {
      console.log(`Pagamento não aprovado: ${paymentStatus}`);
      return new Response(
        JSON.stringify({ received: true, message: "Pagamento não aprovado, ignorando" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Buscar lead
    const { data: lead, error: findError } = await supabase
      .from("leads")
      .select("*")
      .eq("id", leadId)
      .single();

    if (findError || !lead) {
      console.error("Lead não encontrado:", leadId, findError);
      return new Response(
        JSON.stringify({ error: "Lead não encontrado" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Atualizar status para paid
    await supabase
      .from("leads")
      .update({ status: "paid" })
      .eq("id", leadId);

    // Disparar geração da música completa
    const lyrics = lead.lyrics_text ? JSON.parse(lead.lyrics_text) : null;
    
    if (!lyrics) {
      console.error("Lyrics não encontradas no lead");
      return new Response(
        JSON.stringify({ error: "Lyrics não encontradas" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const style = `${lead.genre}, ${lead.voice_type.toLowerCase()}`;
    const prompt = lead.lyrics_text;
    const callbackUrl = `${supabaseUrl}/functions/v1/suno-webhook-full`;

    const response = await fetch("https://api.kie.ai/api/v1/generate", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${kieApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt,
        style,
        title: `Melodia para ${lead.target_name}`,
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
        kie_task_id_full: taskId,
        status: "generating_full",
      })
      .eq("id", leadId);

    return new Response(
      JSON.stringify({ 
        received: true, 
        leadId, 
        taskId, 
        status: "generating_full" 
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Erro no payment-webhook:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});