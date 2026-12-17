"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  KeyRound,
  Loader2,
  Shield,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AI_PROVIDERS,
  DEFAULT_AI_PROVIDER_ID,
  getAiProvider,
} from "@/config/ai/providers";

type CredentialMeta = {
  providerId: string;
  model: string;
  last4: string | null;
  keyVersion: number;
  updatedAt: string;
};

type StatusKind = "idle" | "success" | "error" | "info";

type Status = {
  kind: StatusKind;
  message: string;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readCredentialMeta(value: unknown): CredentialMeta | null {
  const root = asRecord(value);
  const raw = asRecord(root?.credential);
  if (!raw) return null;
  if (typeof raw.providerId !== "string" || typeof raw.model !== "string") {
    return null;
  }
  return {
    providerId: raw.providerId,
    model: raw.model,
    last4: typeof raw.last4 === "string" ? raw.last4 : null,
    keyVersion:
      typeof raw.keyVersion === "number" && Number.isFinite(raw.keyVersion)
        ? raw.keyVersion
        : 1,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
  };
}

function readErrorMessage(value: unknown, fallback: string): string {
  const root = asRecord(value);
  if (typeof root?.message === "string" && root.message.trim()) {
    return root.message;
  }
  if (typeof root?.error === "string" && root.error.trim()) {
    return root.error;
  }
  return fallback;
}

function formatUpdatedAt(iso: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

export default function AiKeySection() {
  const [meta, setMeta] = useState<CredentialMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [providerId, setProviderId] = useState<string>(DEFAULT_AI_PROVIDER_ID);
  const [model, setModel] = useState<string>(
    getAiProvider(DEFAULT_AI_PROVIDER_ID).defaultModel,
  );
  const [draftKey, setDraftKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState<"saving" | "testing" | "deleting" | null>(
    null,
  );
  const [status, setStatus] = useState<Status>({ kind: "idle", message: "" });

  const selectedProvider = useMemo(
    () => getAiProvider(providerId),
    [providerId],
  );

  const hasSavedCredential = meta !== null;
  const hasDraftKey = draftKey.trim().length > 0;

  const applyMeta = useCallback((next: CredentialMeta | null) => {
    setMeta(next);
    if (next) {
      setProviderId(next.providerId);
      setModel(next.model);
    } else {
      setProviderId(DEFAULT_AI_PROVIDER_ID);
      setModel(getAiProvider(DEFAULT_AI_PROVIDER_ID).defaultModel);
    }
    setDraftKey("");
    setShowKey(false);
  }, []);

  const loadCredential = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/user/ai-credentials", {
        method: "GET",
        cache: "no-store",
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setLoadError(
          readErrorMessage(data, "Could not load your AI key settings."),
        );
        return;
      }
      applyMeta(readCredentialMeta(data));
    } catch {
      setLoadError("Network error while loading AI key settings.");
    } finally {
      setLoading(false);
    }
  }, [applyMeta]);

  useEffect(() => {
    void loadCredential();
  }, [loadCredential]);

  const handleProviderChange = (nextId: string) => {
    if (nextId === providerId) return;
    const nextProvider = getAiProvider(nextId);
    setProviderId(nextId);
    // Model ids are provider-scoped: a model copied from another provider is
    // rejected upstream (OpenRouter answers 400 "not a valid model ID"), which
    // used to surface as a generic failure. Switching provider starts from that
    // provider's default model instead of carrying an id that cannot work.
    setModel(nextProvider.defaultModel);
    setStatus({ kind: "idle", message: "" });
  };

  const handleTest = async () => {
    const trimmedModel = model.trim();
    const trimmedKey = draftKey.trim();

    if (!trimmedModel) {
      setStatus({
        kind: "error",
        message: "Enter a model name before testing.",
      });
      return;
    }

    if (!trimmedKey && !hasSavedCredential) {
      setStatus({
        kind: "error",
        message: "Paste an API key to test, or save a key first.",
      });
      return;
    }

    setBusy("testing");
    setStatus({ kind: "info", message: "Testing connection…" });

    try {
      const body = trimmedKey
        ? {
            providerId: selectedProvider.id,
            model: trimmedModel,
            key: trimmedKey,
            useSaved: false,
          }
        : { useSaved: true };

      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data: unknown = await res.json().catch(() => null);
      const root = asRecord(data);

      if (res.ok && root?.ok === true) {
        setStatus({
          kind: "success",
          message: trimmedKey
            ? "Test passed. This key works for the selected model."
            : "Test passed. Your saved key works.",
        });
        return;
      }

      const message = readErrorMessage(
        data,
        "Test failed. Check the key, model, and provider, then try again.",
      );
      setStatus({ kind: "error", message });
    } catch {
      setStatus({
        kind: "error",
        message: "Network error while testing the key.",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    const trimmedModel = model.trim();
    const trimmedKey = draftKey.trim();

    if (!trimmedModel) {
      setStatus({
        kind: "error",
        message: "Enter a model name before saving.",
      });
      return;
    }
    if (!trimmedKey) {
      setStatus({
        kind: "error",
        message:
          "Paste an API key to save. For security, saved keys are never shown again.",
      });
      return;
    }

    setBusy("saving");
    setStatus({ kind: "info", message: "Saving encrypted key…" });

    try {
      const res = await fetch("/api/user/ai-credentials", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: selectedProvider.id,
          model: trimmedModel,
          key: trimmedKey,
        }),
      });
      const data: unknown = await res.json().catch(() => null);

      if (!res.ok) {
        const message = readErrorMessage(
          data,
          res.status === 503
            ? "AI key storage is not configured on this server yet."
            : "Could not save the key.",
        );
        setStatus({ kind: "error", message });
        return;
      }

      const savedMeta = readCredentialMeta(data);
      if (savedMeta) {
        applyMeta(savedMeta);
      } else {
        // Defensive fallback: keep local selection but never keep the plaintext.
        setDraftKey("");
        setShowKey(false);
        await loadCredential();
      }

      setStatus({
        kind: "success",
        message:
          "Saved. The key is stored encrypted and will be used for AI features on this account.",
      });
      toast.success("AI key saved.");
    } catch {
      setStatus({
        kind: "error",
        message: "Network error while saving the key.",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!hasSavedCredential) return;
    const confirmed = window.confirm(
      "Remove your saved AI key? AI features will stop working on this account until you add another key.",
    );
    if (!confirmed) return;

    setBusy("deleting");
    setStatus({ kind: "info", message: "Removing saved key…" });

    try {
      const res = await fetch("/api/user/ai-credentials", {
        method: "DELETE",
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        setStatus({
          kind: "error",
          message: readErrorMessage(data, "Could not remove the saved key."),
        });
        return;
      }

      applyMeta(null);
      setStatus({
        kind: "success",
        message: "Saved key removed. Add another key to use AI features again.",
      });
      toast.success("AI key removed.");
    } catch {
      setStatus({
        kind: "error",
        message: "Network error while removing the key.",
      });
    } finally {
      setBusy(null);
    }
  };

  const statusTone =
    status.kind === "error"
      ? "text-destructive"
      : status.kind === "success"
        ? "text-emerald-500"
        : status.kind === "info"
          ? "text-muted-foreground"
          : "text-muted-foreground";

  return (
    <section id="ai-key" className="rounded-2xl border border-border bg-card">
      <div className="px-5 py-4 border-b border-border/30">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Bring your own AI key</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Use your own provider and model for AI features. An AI key is
                required — when none is saved, AI features are unavailable.
              </p>
            </div>
          </div>
          {hasSavedCredential && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-500">
              <CheckCircle2 className="h-3 w-3" />
              Saved
            </span>
          )}
        </div>
      </div>

      <div className="px-5 py-5 space-y-5">
        <div className="rounded-xl border border-border/50 bg-background/60 px-4 py-3">
          <div className="flex items-start gap-2.5">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">
                Stored encrypted on our servers.
              </span>{" "}
              We decrypt it only to make requests on your behalf. The key is
              never shown again after saving.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading AI key settings…
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {loadError}
          </div>
        ) : (
          <>
            {hasSavedCredential ? (
              <div className="rounded-xl border border-border/50 bg-background/40 px-4 py-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Saved credential
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="font-medium text-foreground">
                    {getAiProvider(meta.providerId).label}
                  </span>
                  <span className="text-muted-foreground">·</span>
                  <span className="font-mono text-xs text-foreground">
                    {meta.model}
                  </span>
                  {meta.last4 && (
                    <>
                      <span className="text-muted-foreground">·</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        ••••{meta.last4}
                      </span>
                    </>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatUpdatedAt(meta.updatedAt)
                    ? `Updated ${formatUpdatedAt(meta.updatedAt)}.`
                    : "Saved for this account."}{" "}
                  Paste a new key below to replace it.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-border/50 bg-background/40 px-4 py-3">
                <p className="text-sm text-foreground">No AI key saved.</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Add your own key to use the AI mentor and other AI features.
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="ai-provider"
                  className="text-sm font-medium text-foreground"
                >
                  Provider
                </label>
                <select
                  id="ai-provider"
                  value={providerId}
                  onChange={(e) => handleProviderChange(e.target.value)}
                  disabled={busy !== null}
                  className="w-full rounded-lg border border-border/50 bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {AI_PROVIDERS.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  One provider at a time. Changing providers requires a new key.
                </p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="ai-model"
                  className="text-sm font-medium text-foreground"
                >
                  Model
                </label>
                <input
                  id="ai-model"
                  type="text"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setStatus({ kind: "idle", message: "" });
                  }}
                  disabled={busy !== null}
                  placeholder={selectedProvider.modelPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-lg border border-border/50 bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <p className="text-[11px] text-muted-foreground">
                  Default:{" "}
                  <span className="font-mono">
                    {selectedProvider.defaultModel}
                  </span>
                  . Pick a suggestion or enter any model id this provider
                  supports.
                </p>
                {selectedProvider.suggestedModels &&
                  selectedProvider.suggestedModels.length > 0 && (
                    <div
                      className="flex flex-wrap gap-1.5 pt-0.5"
                      role="group"
                      aria-label="Suggested models"
                    >
                      {selectedProvider.suggestedModels.map((suggestion) => {
                        const active = model.trim() === suggestion.id;
                        return (
                          <button
                            key={suggestion.id}
                            type="button"
                            onClick={() => {
                              setModel(suggestion.id);
                              setStatus({ kind: "idle", message: "" });
                            }}
                            disabled={busy !== null}
                            aria-pressed={active}
                            title={suggestion.id}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                              active
                                ? "border-primary/50 bg-primary/15 text-foreground"
                                : "border-border/50 bg-background text-muted-foreground hover:border-primary/30 hover:text-foreground"
                            }`}
                          >
                            <span>{suggestion.label}</span>
                            {suggestion.free && (
                              <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                                Free
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
              </div>
            </div>

            {selectedProvider.note && (
              <p className="text-[11px] text-muted-foreground">
                {selectedProvider.note}
              </p>
            )}

            <div className="space-y-2">
              <label
                htmlFor="ai-api-key"
                className="text-sm font-medium text-foreground"
              >
                {hasSavedCredential ? "Replace API key" : "API key"}
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
                  <KeyRound className="h-4 w-4" />
                </div>
                <input
                  id="ai-api-key"
                  type={showKey ? "text" : "password"}
                  value={draftKey}
                  onChange={(e) => {
                    setDraftKey(e.target.value);
                    setStatus({ kind: "idle", message: "" });
                  }}
                  disabled={busy !== null}
                  placeholder={
                    hasSavedCredential
                      ? "Paste a new key to replace the saved one"
                      : "Paste your API key"
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-lg border border-border/50 bg-background py-2 pl-9 pr-10 text-sm text-foreground outline-none transition-colors focus:border-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  disabled={busy !== null}
                  className="absolute inset-y-0 right-2 flex items-center rounded-md px-2 text-muted-foreground transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {hasSavedCredential
                  ? "Leave blank to keep the current saved key. To change provider or model, paste the key again and save."
                  : "Your key is sent only when you test or save. It is not stored in your browser."}
              </p>
            </div>

            <div className="flex flex-col gap-3 border-t border-border/30 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className={`min-h-5 text-xs ${statusTone}`} aria-live="polite">
                {status.message}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {hasSavedCredential && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDelete}
                    disabled={busy !== null}
                    className="gap-2 text-destructive hover:text-destructive"
                  >
                    {busy === "deleting" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    {busy === "deleting" ? "Removing..." : "Remove key"}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleTest}
                  disabled={busy !== null}
                  className="gap-2"
                >
                  {busy === "testing" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FlaskConical className="h-4 w-4" />
                  )}
                  {busy === "testing" ? "Testing..." : "Test"}
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={busy !== null || !hasDraftKey}
                  className="gap-2"
                >
                  {busy === "saving" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {busy === "saving" ? "Saving..." : "Save key"}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
