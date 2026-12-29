import { APP_VERSION } from "@/lib/app-version";

export type WhatsNewFeature = {
  title: string;
  description: string;
  icon: string;
};

export type WhatsNewData = {
  version: string;
  /**
   * Version fragment highlighted in the headline. Optional — defaults to the
   * major.minor of `version`. Set it explicitly so the gradient stays correct
   * if the headline wording changes.
   */
  highlight?: string;
  headline: string;
  summary: string;
  features: WhatsNewFeature[];
  fixesSummary: string[];
};

export const WHATS_NEW: WhatsNewData = {
  version: APP_VERSION,
  highlight: "3.5",
  headline: "LynxDEV 3.5 is here",
  summary:
    "New: an AI Mentor that runs on your own provider key and can be summoned right from the page you are reading. Save a key once in your profile, click Ask Lynx on any course chapter, DSA problem or DSA lesson, and the mentor opens with a pre-typed question and the context attached. Plus a chat composer that stays fixed while messages scroll.",
  features: [
    {
      title: "Bring Your Own AI Key",
      description:
        "Connect Mistral, OpenAI, Groq, DeepSeek, OpenRouter or Together AI from your profile. The key is encrypted at rest, tested with a single request, and never shown back to the browser.",
      icon: "KeyRound",
    },
    {
      title: "Ask Lynx in Context",
      description:
        "One click from a course chapter, a DSA problem or a DSA lesson opens the mentor with a sensible question pre-filled and a context chip attached — no auto-send, no wasted tokens.",
      icon: "MessageSquareText",
    },
    {
      title: "Context, Resolved Server-Side",
      description:
        "The browser sends only a short typed reference. The server resolves the page label and context text, so a tampered query string cannot alter the attached context. A prompt query only pre-fills a question for the member to send.",
      icon: "ShieldCheck",
    },
    {
      title: "Composer That Stays Put",
      description:
        "The chat workspace locks to the viewport and the message list scrolls on its own, so the input and the context chip stay anchored at the bottom.",
      icon: "PanelBottom",
    },
  ],
  fixesSummary: [
    "Six OpenAI-compatible providers behind a closed base-URL registry — no free-text URL, so the key test and chat routes cannot be turned into an SSRF proxy",
    "AI keys sealed with AES-256-GCM, bound to the signed-in user as additional authenticated data, and never logged or echoed back",
    "No platform AI fallback: without a saved key the mentor shows a setup card linking to profile settings instead of silently spending a shared key",
    "Distinct provider errors for invalid keys, billing-required (402) and access-denied (403), plus a test-key action capped at one token",
    "In-context refs validated by a strict grammar with 500-character prompt and 4,000-character context caps; stale or unknown refs degrade to normal chat",
    "Ask Lynx entry points on chapters, problems and DSA lessons, with the context chip following follow-up turns until you remove it",
    "Chat layout fixed to 100dvh with the composer anchored; the floating help button steps aside on /mentor",
  ],
};
