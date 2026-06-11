# Dev Log - Melodias de Amor

## Resumo do Dia (11/06/2026)

### ✅ BACKEND COMPLETO - 7 Edge Functions Criadas

| Function | Arquivo | Descrição |
|----------|---------|-----------|
| `gerar-musica-preview` | `supabase/functions/gerar-musica-preview/index.ts` | Dispara geração preview 60s via Kie.ai/Suno |
| `suno-webhook-preview` | `supabase/functions/suno-webhook-preview/index.ts` | Callback Kie.ai → salva `audio_preview_url`, status `preview_ready` |
| `gerar-musica-completa` | `supabase/functions/gerar-musica-completa/index.ts` | Dispara geração completa pós-pagamento |
| `suno-webhook-full` | `supabase/functions/suno-webhook-full/index.ts` | Callback música completa → salva `audio_full_url`, status `full_ready` |
| `payment-webhook` | `supabase/functions/payment-webhook/index.ts` | Webhook Asaas (`PAYMENT_RECEIVED`) → status `paid` → dispara completa |
| `clean-old-audios` | `supabase/functions/clean-old-audios/index.ts` | Cron 7 dias - limpa Storage + URLs expiradas |
| `gerar-letra-openai` | `supabase/functions/gerar-letra-openai/index.ts` | Gera letra via OpenAI GPT-4o-mini (protege API key) |

### ✅ BANCO DE DADOS - Migration Corrigida

**Arquivo:** `supabase/migrations/20250610_add_preview_columns.sql` (idempotente, roda uma vez)
- Cria tabela `leads` se não existir
- Habilita RLS + 3 policies (insert/select/update próprio usuário)
- Adiciona colunas: `kie_task_id_preview`, `audio_preview_url`, `preview_duration`, `preview_error`, `kie_task_id_full`, `audio_full_url`, `lyrics_text`, `delete_at`
- Índices para webhook performance
- Constraint `status` expandida com 9 valores

### ✅ FRONTEND - Integração Parcial

| Arquivo | O que foi feito |
|---------|-----------------|
| `src/types.ts` | `LeadQuizData` expandido com campos de música |
| `src/lib/supabase.ts` | `invokeGenerateLyrics()`, `invokeGeneratePreview()`, `fetchLeadById()` |
| `src/hooks/useMusicPreview.ts` | Hook polling 3s para `audio_preview_url` |
| `src/App.tsx` | `handleFormFinish` chama OpenAI → Kie.ai preview → inicia polling |
| `.env.local` | `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` configurados |

---

## Checklist Atualizado

### Backend - Deploy Pendente
- [ ] `npx supabase functions deploy` (todas as 7)
- [ ] Secrets no Supabase Dashboard:
  - [ ] `KIE_AI_API_KEY`
  - [ ] `SUPABASE_SERVICE_ROLE_KEY` (já fornecida)
  - [ ] `ASAAS_API_KEY` (já fornecida)
  - [ ] `OPENAI_API_KEY` (já fornecida)
- [ ] Webhook no Asaas: `https://bfkhzncplyygtrevwhcn.supabase.co/functions/v1/payment-webhook` → evento `PAYMENT_RECEIVED`
- [ ] Migration SQL rodou com sucesso (✅ "Success. No rows returned")

### Frontend - Pendente (3 itens)
- [ ] **Loading view**: usar `previewStatus`/`previewAudioUrl`/`previewError` do hook (substituir `loadingStep` fake)
- [ ] **Checkout Asaas**: criar cobrança Pix via API, `externalReference = leadId`, mostrar QR Code real
- [ ] **Success view**: tocar `audio_full_url` (se unlocked) ou `audio_preview_url`, mostrar letra, download MP3

---

## Próxima Ação Imediata

**Atualizar Loading view** no `App.tsx` para consumir o hook `useMusicPreview` (já criado e conectado no `handleFormFinish`).