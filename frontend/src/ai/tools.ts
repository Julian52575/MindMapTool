/** What the destination does with a pre-filled prompt (D50). */
export type AutoSend = "never" | "signedOut" | "always";

export interface AiTool {
  id: string;
  label: string;
  /** Link template with `{prompt}`; empty when the tool has no working pre-fill. */
  link: string;
  home: string;
  autoSend: AutoSend;
  /** Monogram badge colours: a neutral stand-in for the vendor's logo. */
  badge: { text: string; bg: string; fg: string };
}

/** Observed in third-party tests of Nov 2026, none documented as stable: re-test before shipping (D50). */
export const AI_TOOLS: readonly AiTool[] = [
  { id: "claude", label: "Claude", link: "https://claude.ai/new?q={prompt}", home: "https://claude.ai/new", autoSend: "never", badge: { text: "C", bg: "#b5532f", fg: "#ffffff" } },
  { id: "chatgpt", label: "ChatGPT", link: "https://chatgpt.com/?q={prompt}", home: "https://chatgpt.com/", autoSend: "signedOut", badge: { text: "G", bg: "#0d7a5f", fg: "#ffffff" } },
  { id: "gemini", label: "Gemini", link: "", home: "https://gemini.google.com/app", autoSend: "never", badge: { text: "Ge", bg: "#2b5fd9", fg: "#ffffff" } },
  { id: "mistral", label: "Mistral", link: "https://chat.mistral.ai/chat?q={prompt}", home: "https://chat.mistral.ai/chat", autoSend: "always", badge: { text: "M", bg: "#b84a00", fg: "#ffffff" } },
];

/** Browsers and servers cut URLs somewhere past 8 000 characters. */
export const LINK_CAP = 8000;

/** "home": the tool has no link template; "long": the link would be too long or cannot be encoded. */
export function buildLink(t: Pick<AiTool, "link" | "home">, prompt: string): { url: string; kind: "link" | "home" | "long" } {
  if (!t.link) return { url: t.home, kind: "home" };
  try {
    const url = t.link.split("{prompt}").join(encodeURIComponent(prompt));
    if (url.length <= LINK_CAP) return { url, kind: "link" };
  } catch {
    // lone surrogates make encodeURIComponent throw
  }
  return { url: t.home, kind: "long" };
}
