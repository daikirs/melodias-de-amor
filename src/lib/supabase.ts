import { createClient } from "@supabase/supabase-js";
import { LeadQuizData } from "../types";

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
  status: "pending" | "paid" | "completed";
  audio_url?: string | null;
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
    audio_url: leadData.audioUrl || null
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
