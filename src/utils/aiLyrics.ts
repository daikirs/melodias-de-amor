import { supabase } from "../lib/supabase";
import { LyricsResult } from "./lyricsGenerator";

export interface AiLyricsRequest {
  targetName: string;
  relationship: string;
  qualities: string;
  unforgettableMoments: string;
  occasion: string;
  genre: string;
  voiceType: string;
}

export async function generateAiLyrics(
  data: AiLyricsRequest
): Promise<{ lyrics: string } | { error: string }> {
  const { data: result, error } = await supabase.functions.invoke("gerar-letra", {
    body: data,
  });

  if (error) {
    return { error: error.message };
  }

  return { lyrics: result.lyrics };
}

export function parseAiLyricsToStructure(rawLyrics: string): LyricsResult {
  const sections = {
    title: "Melodia Personalizada",
    intro: "",
    verso1: "",
    verso2: "",
    refrao: "",
    ponte: "",
    outro: "",
  };

  const lines = rawLyrics.split("\n");
  let currentSection = "intro";

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
      const tag = trimmed.slice(1, -1).toLowerCase();
      if (tag === "intro") currentSection = "intro";
      else if (tag === "verso 1") currentSection = "verso1";
      else if (tag === "verso 2") currentSection = "verso2";
      else if (tag === "refrão" || tag === "refrao") currentSection = "refrao";
      else if (tag === "ponte") currentSection = "ponte";
      else if (tag === "outro") currentSection = "outro";
      continue;
    }
    if (trimmed) {
      sections[currentSection as keyof typeof sections] += trimmed + "\n";
    }
  }

  Object.keys(sections).forEach((key) => {
    sections[key as keyof typeof sections] = sections[key as keyof typeof sections].trim();
  });

  return sections as LyricsResult;
}