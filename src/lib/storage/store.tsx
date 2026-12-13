"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { createSeedState } from "../data/seed";
import {
  applyAddAccount,
  applyDecideOffer,
  applySubmitOffer,
  applyUpdateOutboxStatus,
  applyUpdatePolicy,
  readLocalWorkspace,
  VpDecisionAction,
  writeLocalWorkspace,
} from "./local-store";
import {
  AccountContract,
  AiProviderChoice,
  OutboxMessage,
  RenewalOffer,
  RenewAppState,
  RevOpsPolicy,
  SubmitOfferPayload,
} from "./types";

const AI_SETTINGS_STORAGE_KEY = "renewpilot-ai-settings-v1";
const WORKSPACE_ID_STORAGE_KEY = "renewpilot-workspace-id-v1";

export interface ClientAiSettings {
  provider: AiProviderChoice;
  apiKey: string;
  model: string;
  webhookUrl: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "error";
}

interface RenewStoreContextValue {
  state: RenewAppState;
  storageMode: "local" | "supabase";
  workspaceId: string;
  isLoading: boolean;
  isSyncing: boolean;
  aiSettings: ClientAiSettings;
  updateAiSettings: (next: ClientAiSettings) => void;
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastItem["tone"]) => void;
  dismissToast: (id: string) => void;
  submitOffer: (payload: SubmitOfferPayload) => Promise<RenewalOffer | null>;
  decideOffer: (params: {
    offerId: string;
    decision: VpDecisionAction;
    decidedBy?: string;
    counterCommercialDiscountPercent?: number;
    note?: string;
  }) => Promise<void>;
  updatePolicy: (policy: RevOpsPolicy) => Promise<void>;
  addAccount: (account: Omit<AccountContract, "id">) => Promise<void>;
  dispatchOutboxWebhook: (outboxId: string, webhookUrl?: string) => Promise<boolean>;
  resetWorkspace: () => Promise<void>;
}

const DEFAULT_AI_SETTINGS: ClientAiSettings = {
  provider: "auto",
  apiKey: "",
  model: "",
  webhookUrl: "",
};

const RenewStoreContext = createContext<RenewStoreContextValue | null>(null);

function getOrCreateWorkspaceId(): string {
  if (typeof window === "undefined") return "default";
  try {
    const existing = window.localStorage.getItem(WORKSPACE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,32}$/.test(existing)) {
      return existing;
    }
    const created = `ws_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(WORKSPACE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return "default";
  }
}

export function RenewStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<RenewAppState>(() => createSeedState());
  const [storageMode, setStorageMode] = useState<"local" | "supabase">("local");
  const [workspaceId, setWorkspaceId] = useState<string>("default");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [aiSettings, setAiSettings] = useState<ClientAiSettings>(DEFAULT_AI_SETTINGS);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastItem["tone"] = "info") => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }].slice(-4));
      setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const wsId = getOrCreateWorkspaceId();
      let loadedSettings: ClientAiSettings | null = null;
      try {
        const rawSettings = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings) as Partial<ClientAiSettings>;
          loadedSettings = {
            provider: parsed.provider ?? "auto",
            apiKey: parsed.apiKey ?? "",
            model: parsed.model ?? "",
            webhookUrl: parsed.webhookUrl ?? "",
          };
        }
      } catch {
        // ignore invalid settings
      }

      try {
        const res = await fetch("/api/workspace", {
          headers: { "x-renewpilot-workspace": wsId },
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Workspace API unavailable");
        const json = (await res.json()) as {
          storageMode: "local" | "supabase";
          state?: RenewAppState;
        };
        if (cancelled) return;
        setWorkspaceId(wsId);
        if (loadedSettings) setAiSettings(loadedSettings);
        if (json.storageMode === "supabase" && json.state) {
          setStorageMode("supabase");
          setState(json.state);
        } else {
          setStorageMode("local");
          setState(readLocalWorkspace());
        }
      } catch {
        if (!cancelled) {
          setWorkspaceId(wsId);
          if (loadedSettings) setAiSettings(loadedSettings);
          setStorageMode("local");
          setState(readLocalWorkspace());
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateAiSettings = useCallback((next: ClientAiSettings) => {
    setAiSettings(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  }, []);

  const syncMutation = useCallback(
    async (
      body: Record<string, unknown>,
      localApply: (prev: RenewAppState) => RenewAppState
    ): Promise<RenewAppState> => {
      setIsSyncing(true);
      try {
        if (storageMode === "supabase") {
          const res = await fetch("/api/workspace", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-renewpilot-workspace": workspaceId,
            },
            body: JSON.stringify(body),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              storageMode: "local" | "supabase";
              state?: RenewAppState;
            };
            if (json.storageMode === "supabase" && json.state) {
              setState(json.state);
              return json.state;
            }
          }
        }

        let nextSnapshot = state;
        setState((prev) => {
          nextSnapshot = localApply(prev);
          writeLocalWorkspace(nextSnapshot);
          return nextSnapshot;
        });
        return nextSnapshot;
      } finally {
        setIsSyncing(false);
      }
    },
    [storageMode, workspaceId, state]
  );

  const submitOffer = useCallback(
    async (payload: SubmitOfferPayload): Promise<RenewalOffer | null> => {
      if (storageMode === "supabase") {
        const res = await fetch("/api/workspace", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-renewpilot-workspace": workspaceId,
          },
          body: JSON.stringify({ type: "submit_offer", payload }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            storageMode: "local" | "supabase";
            state?: RenewAppState;
            createdOffer?: RenewalOffer;
          };
          if (json.storageMode === "supabase" && json.state) {
            setState(json.state);
            return json.createdOffer ?? null;
          }
        }
      }

      let created: RenewalOffer | null = null;
      setState((prev) => {
        const res = applySubmitOffer(prev, payload);
        created = res.createdOffer;
        writeLocalWorkspace(res.nextState);
        return res.nextState;
      });
      return created;
    },
    [storageMode, workspaceId]
  );

  const decideOffer = useCallback(
    async (params: {
      offerId: string;
      decision: VpDecisionAction;
      decidedBy?: string;
      counterCommercialDiscountPercent?: number;
      note?: string;
    }) => {
      await syncMutation(
        {
          type: "decide_offer",
          offerId: params.offerId,
          decision: params.decision,
          decidedBy: params.decidedBy,
          counterCommercialDiscountPercent: params.counterCommercialDiscountPercent,
          note: params.note,
        },
        (prev) => applyDecideOffer(prev, params).nextState
      );
    },
    [syncMutation]
  );

  const updatePolicy = useCallback(
    async (policy: RevOpsPolicy) => {
      await syncMutation(
        { type: "update_policy", policy },
        (prev) => applyUpdatePolicy(prev, policy)
      );
    },
    [syncMutation]
  );

  const addAccount = useCallback(
    async (account: Omit<AccountContract, "id">) => {
      await syncMutation(
        { type: "add_account", account },
        (prev) => applyAddAccount(prev, account)
      );
    },
    [syncMutation]
  );

  const dispatchOutboxWebhook = useCallback(
    async (outboxId: string, webhookUrl?: string): Promise<boolean> => {
      const msg = state.outbox.find((m) => m.id === outboxId);
      if (!msg) return false;

      try {
        const res = await fetch("/api/webhooks/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            webhookUrl: webhookUrl?.trim() || aiSettings.webhookUrl?.trim() || undefined,
            event: msg.workflow,
            payload: {
              id: msg.id,
              subject: msg.subject,
              recipient: msg.recipient,
              bodyPreview: msg.bodyPreview,
              ...msg.payloadJson,
            },
          }),
        });
        const json = (await res.json()) as { ok: boolean; error?: string; simulated?: boolean };
        const nextStatus: OutboxMessage["deliveryStatus"] = json.ok ? "dispatched" : "failed";

        await syncMutation(
          { type: "update_outbox_status", outboxId, deliveryStatus: nextStatus },
          (prev) => applyUpdateOutboxStatus(prev, outboxId, nextStatus)
        );

        if (json.ok) {
          pushToast(
            json.simulated
              ? "Outbox payload validated and marked dispatched (no external webhook URL configured)."
              : "Webhook payload dispatched successfully.",
            "success"
          );
          return true;
        }
        pushToast(json.error ?? "Webhook dispatch failed.", "error");
        return false;
      } catch {
        pushToast("Webhook dispatch failed due to a network error.", "error");
        return false;
      }
    },
    [state.outbox, aiSettings.webhookUrl, syncMutation, pushToast]
  );

  const resetWorkspace = useCallback(async () => {
    await syncMutation({ type: "reset_workspace" }, () => createSeedState());
    pushToast("Sample workspace data restored.", "info");
  }, [syncMutation, pushToast]);

  return (
    <RenewStoreContext.Provider
      value={{
        state,
        storageMode,
        workspaceId,
        isLoading,
        isSyncing,
        aiSettings,
        updateAiSettings,
        toasts,
        pushToast,
        dismissToast,
        submitOffer,
        decideOffer,
        updatePolicy,
        addAccount,
        dispatchOutboxWebhook,
        resetWorkspace,
      }}
    >
      {children}
    </RenewStoreContext.Provider>
  );
}

export function useRenewStore(): RenewStoreContextValue {
  const ctx = useContext(RenewStoreContext);
  if (!ctx) {
    throw new Error("useRenewStore must be used inside RenewStoreProvider");
  }
  return ctx;
}
