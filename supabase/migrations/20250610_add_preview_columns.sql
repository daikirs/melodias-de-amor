-- Migration completa: cria tabela leads (se não existe) + adiciona colunas de preview/música
-- Execute este arquivo UMA VEZ no Supabase SQL Editor

-- 1. CRIAR TABELA LEADS (se não existir)
CREATE TABLE IF NOT EXISTS public.leads (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    target_name VARCHAR(100) NOT NULL,
    relationship VARCHAR(100) NOT NULL,
    qualities VARCHAR(1000) NOT NULL,
    unforgettable_moments VARCHAR(1000) NOT NULL,
    special_message VARCHAR(1000),
    occasion VARCHAR(100) NOT NULL,
    genre VARCHAR(100) NOT NULL,
    voice_type VARCHAR(100) NOT NULL,
    plan_id VARCHAR(50) NOT NULL CHECK (plan_id IN ('basico', 'flash')),
    client_name VARCHAR(100) NOT NULL,
    client_email VARCHAR(150) NOT NULL,
    client_whatsapp VARCHAR(50) NOT NULL,
    coupon_code VARCHAR(50),
    status VARCHAR(50) DEFAULT 'pending' NOT NULL CHECK (status IN (
        'pending', 
        'paid', 
        'completed', 
        'generating_preview', 
        'preview_ready', 
        'preview_failed',
        'generating_full',
        'full_ready',
        'full_failed'
    )),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. HABILITAR RLS + POLÍTICAS
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir inserção de leads pelo próprio usuário" ON public.leads;
DROP POLICY IF EXISTS "Permitir leitura dos próprios leads" ON public.leads;
DROP POLICY IF EXISTS "Permitir atualização dos próprios leads" ON public.leads;

CREATE POLICY "Permitir inserção de leads pelo próprio usuário" 
ON public.leads FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Permitir leitura dos próprios leads" 
ON public.leads FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Permitir atualização dos próprios leads" 
ON public.leads FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 3. ADICIONAR COLUNAS DE PREVIEW/MÚSICA COMPLETA
ALTER TABLE public.leads 
ADD COLUMN IF NOT EXISTS kie_task_id_preview VARCHAR(100),
ADD COLUMN IF NOT EXISTS audio_preview_url TEXT,
ADD COLUMN IF NOT EXISTS preview_duration INTEGER DEFAULT 60,
ADD COLUMN IF NOT EXISTS preview_error TEXT,
ADD COLUMN IF NOT EXISTS kie_task_id_full VARCHAR(100),
ADD COLUMN IF NOT EXISTS audio_full_url TEXT,
ADD COLUMN IF NOT EXISTS lyrics_text TEXT,
ADD COLUMN IF NOT EXISTS delete_at TIMESTAMP WITH TIME ZONE 
DEFAULT (timezone('utc'::text, now()) + INTERVAL '7 days');

-- 4. ÍNDICES PARA PERFORMANCE NOS WEBHOOKS
CREATE INDEX IF NOT EXISTS idx_leads_kie_task_id_preview ON public.leads(kie_task_id_preview);
CREATE INDEX IF NOT EXISTS idx_leads_kie_task_id_full ON public.leads(kie_task_id_full);
CREATE INDEX IF NOT EXISTS idx_leads_delete_at ON public.leads(delete_at);

-- 5. GARANTIR CONSTRAINT DE STATUS ATUALIZADA (idempotente)
ALTER TABLE public.leads 
DROP CONSTRAINT IF EXISTS leads_status_check;

ALTER TABLE public.leads 
ADD CONSTRAINT leads_status_check 
CHECK (status IN (
  'pending', 
  'paid', 
  'completed', 
  'generating_preview', 
  'preview_ready', 
  'preview_failed',
  'generating_full',
  'full_ready',
  'full_failed'
));