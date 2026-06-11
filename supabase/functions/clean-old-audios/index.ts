import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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

    const agora = new Date().toISOString();

    // Buscar leads expirados (delete_at passou) e que têm áudio
    const { data: leads, error } = await supabase
      .from("leads")
      .select("id, audio_preview_url, audio_full_url")
      .lt("delete_at", agora)
      .or(`audio_preview_url.not.is.null,audio_full_url.not.is.null`);

    if (error) throw error;

    let cleaned = 0;
    const errors: string[] = [];

    for (const lead of leads) {
      try {
        // Deletar do Storage se estiver usando Supabase Storage
        if (lead.audio_preview_url) {
          const fileName = lead.audio_preview_url.split('/').pop();
          if (fileName) {
            await supabase.storage.from("audios").remove([fileName]);
          }
        }

        if (lead.audio_full_url) {
          const fileName = lead.audio_full_url.split('/').pop();
          if (fileName) {
            await supabase.storage.from("audios").remove([fileName]);
          }
        }

        // Limpar URLs no banco
        await supabase
          .from("leads")
          .update({ 
            audio_preview_url: null,
            audio_full_url: null,
          })
          .eq("id", lead.id);

        cleaned++;
      } catch (err) {
        errors.push(`Lead ${lead.id}: ${err.message}`);
      }
    }

    return new Response(
      JSON.stringify({ 
        cleaned, 
        errors: errors.length > 0 ? errors : undefined,
        timestamp: agora 
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("Erro no clean-old-audios:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});