import { createClient } from "@supabase/supabase-js";
import { LeadQuizData, LyricsResult } from "../types";

// Carrega as variáveis de ambiente do Vite
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

// Inicializa o cliente do Supabase
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Interface para a tabela 'leads' no Supabase
 */
export interface SupabaseLeadRow {
  id?: string;
  user_id?: string;
  target_name: string;
  relationship: string;
  qualities: string;
  unforgettable_moments: string;
  special_message?: string;
  occasion: string;
  genre: string;
  voice_type: string;
  plan_id: "basico" | "flash";
  client_name: string;
  client_email: string;
  client_whatsapp: string;
  coupon_code?: string;
  status: "pending" | "paid" | "completed" | "generating_preview" | "preview_ready" | "preview_failed" | "generating_full" | "full_ready" | "full_failed";
  audio_url?: string | null;
  audio_preview_url?: string | null;
  preview_duration?: number;
  preview_error?: string | null;
  kie_task_id_preview?: string | null;
  kie_task_id_full?: string | null;
  audio_full_url?: string | null;
  lyrics_text?: string | null;
  delete_at?: string | null;
  created_at?: string;
}

/**
 * Função para garantir que o usuário está autenticado anonimamente antes de salvar dados.
 * O RLS (Row Level Security) exige um user_id associado.
 */
export async function assegurarAutenticacaoAnonima() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) return session.user;

    const { data, error } = await supabase.auth.signInAnonymously();
    if (error) throw error;
    return data.user;
  } catch (error) {
    console.error("Falha na autenticação anônima do Supabase:", error);
    return null;
  }
}

/**
 * Salva ou atualiza um Lead no Supabase
 */
export async function saveLead(
  leadData: LeadQuizData & { audioUrl?: string | null }
): Promise<{ id: string; savedToSupabase: boolean }> {
  // Garante a sessão antes de realizar operações de escrita para respeitar o RLS
  const user = await assegurarAutenticacaoAnonima();
  const leadId = leadData.id || crypto.randomUUID();

  // Mapeia o objeto do formulário para o padrão de colunas em snake_case do Postgres
  const payload: SupabaseLeadRow = {
    user_id: user?.id,
    target_name: leadData.targetName,
    relationship: leadData.relationship === "Outro" ? (leadData.customRelationship || "Outro") : leadData.relationship,
    qualities: leadData.qualities,
    unforgettable_moments: leadData.unforgettableMoments,
    special_message: leadData.specialMessage || undefined,
    occasion: leadData.occasion === "Outra Ocasião" ? (leadData.customOccasion || "Outra") : leadData.occasion,
    genre: leadData.genre === "Outro Estilo" ? (leadData.customGenre || "Outro") : leadData.genre,
    voice_type: leadData.voiceType,
    plan_id: leadData.planId,
    client_name: leadData.clientName,
    client_email: leadData.clientEmail,
    client_whatsapp: leadData.clientWhatsapp,
    coupon_code: leadData.couponCode || undefined,
    status: leadData.status || "pending",
    audio_url: leadData.audioUrl || null,
    audio_preview_url: (leadData as any).audioPreviewUrl || null,
    preview_duration: (leadData as any).previewDuration || null,
    preview_error: (leadData as any).previewError || null,
    kie_task_id_preview: (leadData as any).kieTaskIdPreview || null,
    kie_task_id_full: (leadData as any).kieTaskIdFull || null,
    audio_full_url: (leadData as any).audioFullUrl || null,
    lyrics_text: (leadData as any).lyricsText || null,
  };

  let savedToSupabase = false;

  try {
    // Tenta fazer um upsert utilizando o ID como chave primária
    const { error } = await supabase
      .from("leads")
      .upsert({ id: leadId, ...payload }, { onConflict: "id" });

    if (error) throw error;
    savedToSupabase = true;
  } catch (error) {
    console.error("Erro ao salvar lead no Supabase:", error);
  }

  // Fallback para LocalStorage para garantir UX robusto em caso de falha de rede
  try {
    const localLeadsRaw = localStorage.getItem("melodias_de_amor_leads");
    const localLeads = localLeadsRaw ? JSON.parse(localLeadsRaw) : [];
    const index = localLeads.findIndex((l: any) => l.id === leadId);
    
    const localData = { ...leadData, id: leadId, audioUrl: leadData.audioUrl };
    if (index >= 0) {
      localLeads[index] = localData;
    } else {
      localLeads.push(localData);
    }
    localStorage.setItem("melodias_de_amor_leads", JSON.stringify(localLeads));
    localStorage.setItem("melodias_de_amor_recent", JSON.stringify(localData));
  } catch (e) {
    console.error("Falha ao salvar lead em cache local (LocalStorage):", e);
  }

  return { id: leadId, savedToSupabase };
}

/**
 * Invoca a Edge Function para gerar preview da música (60s)
 */
export async function invokeGeneratePreview(
  leadId: string,
  lyrics: {
    intro: string;
    verso1: string;
    verso2: string;
    refrao: string;
    ponte: string;
    outro: string;
    title: string;
  },
  genre: string,
  voiceType: string,
  targetName: string
): Promise<{ taskId: string; status: string } | { error: string }> {
  const { data, error } = await supabase.functions.invoke("gerar-musica-preview", {
    body: { leadId, lyrics, genre, voiceType, targetName },
  });

  if (error) {
    console.error("Erro ao invocar gerar-musica-preview:", error);
    return { error: error.message };
  }

  return data as { taskId: string; status: string };
}

/**
 * Busca lead por ID (para polling do preview)
 */
export async function fetchLeadById(leadId: string): Promise<SupabaseLeadRow | null> {
  const { data, error } = await supabase
    .from("leads")
    .select("*")
    .eq("id", leadId)
    .single();

  if (error) {
    console.error("Erro ao buscar lead:", error);
    return null;
  }

  return data as SupabaseLeadRow;
}

/**
 * Invoca a Edge Function para gerar letra via OpenAI
 */
export async function invokeGenerateLyrics(
  quizData: LeadQuizData
): Promise<LyricsResult | { error: string }> {
  const chosenGenre = quizData.genre === "Outro Estilo" ? (quizData.customGenre || "Estilo Personalizado") : quizData.genre;
  const relationship = quizData.relationship === "Outro" ? (quizData.customRelationship || "Especial") : quizData.relationship;
  const occasion = quizData.occasion === "Outra Ocasião" ? (quizData.customOccasion || "Ocasião") : quizData.occasion;

  const { data, error } = await supabase.functions.invoke("gerar-letra-openai", {
    body: {
      targetName: quizData.targetName,
      relationship,
      qualities: quizData.qualities,
      unforgettableMoments: quizData.unforgettableMoments,
      occasion,
      genre: chosenGenre,
      voiceType: quizData.voiceType,
    },
  });

  if (error) {
    console.error("Erro ao invocar gerar-letra-openai:", error);
    return { error: error.message };
  }

  if ("error" in data) {
    return { error: data.error };
  }

  return data.lyrics as LyricsResult;
}
