import { useState, useEffect, useCallback } from "react";
import { fetchLeadById, SupabaseLeadRow } from "../lib/supabase";

interface UseMusicPreviewResult {
  lead: SupabaseLeadRow | null;
  status: "idle" | "polling" | "ready" | "error";
  audioUrl: string | null;
  error: string | null;
  startPolling: (leadId: string) => void;
  stopPolling: () => void;
}

export function useMusicPreview(): UseMusicPreviewResult {
  const [lead, setLead] = useState<SupabaseLeadRow | null>(null);
  const [status, setStatus] = useState<"idle" | "polling" | "ready" | "error">("idle");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pollingLeadId, setPollingLeadId] = useState<string | null>(null);
  const [intervalId, setIntervalId] = useState<number | null>(null);

  const stopPolling = useCallback(() => {
    if (intervalId) {
      clearInterval(intervalId);
      setIntervalId(null);
    }
    setPollingLeadId(null);
    setStatus("idle");
  }, [intervalId]);

  const startPolling = useCallback((leadId: string) => {
    stopPolling();
    setPollingLeadId(leadId);
    setStatus("polling");
    setError(null);

    const poll = async () => {
      const data = await fetchLeadById(leadId);
      if (!data) {
        setError("Lead não encontrado");
        setStatus("error");
        stopPolling();
        return;
      }

      setLead(data);

      if (data.status === "preview_ready" && data.audio_preview_url) {
        setAudioUrl(data.audio_preview_url);
        setStatus("ready");
        stopPolling();
      } else if (data.status === "preview_failed") {
        setError(data.preview_error || "Falha na geração do preview");
        setStatus("error");
        stopPolling();
      }
    };

    poll();
    const id = window.setInterval(poll, 3000);
    setIntervalId(id);
  }, [stopPolling]);

  useEffect(() => {
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [intervalId]);

  return {
    lead,
    status,
    audioUrl,
    error,
    startPolling,
    stopPolling,
  };
}