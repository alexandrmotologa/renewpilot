import { createSeedState } from "../data/seed";
import {
  applyAddAccount,
  applyDecideOffer,
  applySubmitOffer,
  applyUpdateOutboxStatus,
  applyUpdatePolicy,
  VpDecisionAction,
} from "./local-store";
import {
  AccountContract,
  AuditEvent,
  OutboxMessage,
  RenewalOffer,
  RenewAppState,
  RenewAppStateSchema,
  RevOpsPolicy,
  SubmitOfferPayload,
} from "./types";

export interface SupabaseServerConfig {
  url: string;
  apiKey: string;
  serverSecret: string;
}

export function getSupabaseConfig(): SupabaseServerConfig | null {
  const url = process.env.SUPABASE_URL?.trim();
  const apiKey = process.env.SUPABASE_API_KEY?.trim();
  const serverSecret = process.env.RENEWPILOT_SERVER_DB_SECRET?.trim();
  if (!url || !apiKey || !serverSecret) return null;
  return { url: url.replace(/\/$/, ""), apiKey, serverSecret };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function sanitizeWorkspaceId(raw?: string | null): string {
  const clean = (raw ?? "default").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  return clean || "default";
}

export async function sbFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase server configuration is not available.");
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", cfg.apiKey);
  headers.set("Authorization", `Bearer ${cfg.apiKey}`);
  headers.set("x-renewpilot-server-secret", cfg.serverSecret);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supabase REST ${res.status}: ${errText.slice(0, 200)}`);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

interface WorkspaceRow {
  id: string;
  version: number;
  policy: RevOpsPolicy;
  metrics: RenewAppState["metrics"];
}

interface AccountRow {
  workspace_id: string;
  id: string;
  company_name: string;
  industry: string;
  account_owner: string;
  csm_email: string;
  executive_sponsor: string;
  arr_eur: number | string;
  contracted_seats: number;
  active_seats: number;
  usage_trend_delta: number | string;
  unresolved_p1_tickets: number;
  measured_uptime_percent: number | string;
  days_to_renewal: number;
  renewal_date: string;
  incidents: AccountContract["incidents"];
  notes: string;
  sort_order: number;
}

interface OfferRow {
  workspace_id: string;
  id: string;
  account_id: string;
  company_name: string;
  industry: string;
  account_owner: string;
  arr_eur: number | string;
  days_to_renewal: number;
  renewal_date: string;
  health_score: number;
  risk_tier: RenewalOffer["riskTier"];
  measured_uptime_percent: number | string;
  sla_credit_percent: number | string;
  monthly_fee_eur: number | string;
  monthly_sla_credit_eur: number | string;
  annual_credit_impact_eur: number | string;
  commercial_discount_percent: number | string;
  total_concession_percent: number | string;
  total_concession_eur: number | string;
  net_retained_arr_eur: number | string;
  gate_verdict: RenewalOffer["gateVerdict"];
  status: RenewalOffer["status"];
  qbr_brief: RenewalOffer["qbrBrief"];
  source_notes: string;
  ai_engine: RenewalOffer["aiEngine"];
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}

interface AuditRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  actor: AuditEvent["actor"];
  actor_name: string;
  workflow: AuditEvent["workflow"];
  summary: string;
  minutes_saved: number;
}

interface OutboxRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  channel: OutboxMessage["channel"];
  recipient: string;
  subject: string;
  body_preview: string;
  payload_json: Record<string, unknown>;
  delivery_status: OutboxMessage["deliveryStatus"];
  workflow: string;
}

function toAccountRow(workspaceId: string, acct: AccountContract, sortOrder: number): AccountRow {
  return {
    workspace_id: workspaceId,
    id: acct.id,
    company_name: acct.companyName,
    industry: acct.industry,
    account_owner: acct.accountOwner,
    csm_email: acct.csmEmail,
    executive_sponsor: acct.executiveSponsor,
    arr_eur: acct.arrEur,
    contracted_seats: acct.contractedSeats,
    active_seats: acct.activeSeats,
    usage_trend_delta: acct.usageTrendDelta,
    unresolved_p1_tickets: acct.unresolvedP1Tickets,
    measured_uptime_percent: acct.measuredUptimePercent,
    days_to_renewal: acct.daysToRenewal,
    renewal_date: acct.renewalDate,
    incidents: acct.incidents,
    notes: acct.notes,
    sort_order: sortOrder,
  };
}

function fromAccountRow(row: AccountRow): AccountContract {
  return {
    id: row.id,
    companyName: row.company_name,
    industry: row.industry,
    accountOwner: row.account_owner,
    csmEmail: row.csm_email,
    executiveSponsor: row.executive_sponsor,
    arrEur: Number(row.arr_eur),
    contractedSeats: Number(row.contracted_seats),
    activeSeats: Number(row.active_seats),
    usageTrendDelta: Number(row.usage_trend_delta),
    unresolvedP1Tickets: Number(row.unresolved_p1_tickets),
    measuredUptimePercent: Number(row.measured_uptime_percent),
    daysToRenewal: Number(row.days_to_renewal),
    renewalDate: row.renewal_date,
    incidents: row.incidents ?? [],
    notes: row.notes ?? "",
  };
}

function toOfferRow(workspaceId: string, offer: RenewalOffer): OfferRow {
  return {
    workspace_id: workspaceId,
    id: offer.id,
    account_id: offer.accountId,
    company_name: offer.companyName,
    industry: offer.industry,
    account_owner: offer.accountOwner,
    arr_eur: offer.arrEur,
    days_to_renewal: offer.daysToRenewal,
    renewal_date: offer.renewalDate,
    health_score: offer.healthScore,
    risk_tier: offer.riskTier,
    measured_uptime_percent: offer.measuredUptimePercent,
    sla_credit_percent: offer.slaCreditPercent,
    monthly_fee_eur: offer.monthlyFeeEur,
    monthly_sla_credit_eur: offer.monthlySlaCreditEur,
    annual_credit_impact_eur: offer.annualCreditImpactEur,
    commercial_discount_percent: offer.commercialDiscountPercent,
    total_concession_percent: offer.totalConcessionPercent,
    total_concession_eur: offer.totalConcessionEur,
    net_retained_arr_eur: offer.netRetainedArrEur,
    gate_verdict: offer.gateVerdict,
    status: offer.status,
    qbr_brief: offer.qbrBrief,
    source_notes: offer.sourceNotes,
    ai_engine: offer.aiEngine,
    decided_by: offer.decidedBy,
    decided_at: offer.decidedAt,
    decision_note: offer.decisionNote,
    created_at: offer.createdAt,
  };
}

function fromOfferRow(row: OfferRow): RenewalOffer {
  return {
    id: row.id,
    accountId: row.account_id,
    companyName: row.company_name,
    industry: row.industry,
    accountOwner: row.account_owner,
    arrEur: Number(row.arr_eur),
    daysToRenewal: Number(row.days_to_renewal),
    renewalDate: row.renewal_date,
    healthScore: Number(row.health_score),
    riskTier: row.risk_tier,
    measuredUptimePercent: Number(row.measured_uptime_percent),
    slaCreditPercent: Number(row.sla_credit_percent),
    monthlyFeeEur: Number(row.monthly_fee_eur),
    monthlySlaCreditEur: Number(row.monthly_sla_credit_eur),
    annualCreditImpactEur: Number(row.annual_credit_impact_eur),
    commercialDiscountPercent: Number(row.commercial_discount_percent),
    totalConcessionPercent: Number(row.total_concession_percent),
    totalConcessionEur: Number(row.total_concession_eur),
    netRetainedArrEur: Number(row.net_retained_arr_eur),
    gateVerdict: row.gate_verdict,
    status: row.status,
    qbrBrief: row.qbr_brief ?? null,
    sourceNotes: row.source_notes ?? "",
    aiEngine: row.ai_engine,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    decisionNote: row.decision_note,
    createdAt: row.created_at,
  };
}

function toAuditRow(workspaceId: string, ev: AuditEvent): AuditRow {
  return {
    workspace_id: workspaceId,
    id: ev.id,
    timestamp: ev.timestamp,
    actor: ev.actor,
    actor_name: ev.actorName,
    workflow: ev.workflow,
    summary: ev.summary,
    minutes_saved: ev.minutesSaved,
  };
}

function fromAuditRow(row: AuditRow): AuditEvent {
  return {
    id: row.id,
    timestamp: row.timestamp,
    actor: row.actor,
    actorName: row.actor_name,
    workflow: row.workflow,
    summary: row.summary,
    minutesSaved: Number(row.minutes_saved ?? 0),
  };
}

function toOutboxRow(workspaceId: string, msg: OutboxMessage): OutboxRow {
  return {
    workspace_id: workspaceId,
    id: msg.id,
    timestamp: msg.timestamp,
    channel: msg.channel,
    recipient: msg.recipient,
    subject: msg.subject,
    body_preview: msg.bodyPreview,
    payload_json: msg.payloadJson,
    delivery_status: msg.deliveryStatus,
    workflow: msg.workflow,
  };
}

function fromOutboxRow(row: OutboxRow): OutboxMessage {
  return {
    id: row.id,
    timestamp: row.timestamp,
    channel: row.channel,
    recipient: row.recipient,
    subject: row.subject,
    bodyPreview: row.body_preview,
    payloadJson: row.payload_json ?? {},
    deliveryStatus: row.delivery_status,
    workflow: row.workflow,
  };
}

async function replaceWorkspaceData(workspaceId: string, state: RenewAppState): Promise<void> {
  await sbFetch("renewpilot_workspaces?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      id: workspaceId,
      version: state.version,
      policy: state.policy,
      metrics: state.metrics,
      updated_at: new Date().toISOString(),
    }),
  });

  await Promise.all([
    sbFetch(`renewpilot_accounts?workspace_id=eq.${encodeURIComponent(workspaceId)}`, {
      method: "DELETE",
    }),
    sbFetch(`renewpilot_offers?workspace_id=eq.${encodeURIComponent(workspaceId)}`, {
      method: "DELETE",
    }),
    sbFetch(`renewpilot_audit_log?workspace_id=eq.${encodeURIComponent(workspaceId)}`, {
      method: "DELETE",
    }),
    sbFetch(`renewpilot_outbox?workspace_id=eq.${encodeURIComponent(workspaceId)}`, {
      method: "DELETE",
    }),
  ]);

  if (state.accounts.length > 0) {
    await sbFetch("renewpilot_accounts", {
      method: "POST",
      body: JSON.stringify(state.accounts.map((a, idx) => toAccountRow(workspaceId, a, idx))),
    });
  }

  if (state.offers.length > 0) {
    await sbFetch("renewpilot_offers", {
      method: "POST",
      body: JSON.stringify(state.offers.map((o) => toOfferRow(workspaceId, o))),
    });
  }

  if (state.auditLog.length > 0) {
    await sbFetch("renewpilot_audit_log", {
      method: "POST",
      body: JSON.stringify(state.auditLog.map((a) => toAuditRow(workspaceId, a))),
    });
  }

  if (state.outbox.length > 0) {
    await sbFetch("renewpilot_outbox", {
      method: "POST",
      body: JSON.stringify(state.outbox.map((m) => toOutboxRow(workspaceId, m))),
    });
  }
}

export async function loadWorkspaceFromSupabase(rawWorkspaceId?: string | null): Promise<RenewAppState> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  const wsRows = await sbFetch<WorkspaceRow[]>(
    `renewpilot_workspaces?id=eq.${encodeURIComponent(workspaceId)}&select=*`
  );

  if (!wsRows || wsRows.length === 0) {
    const seeded = createSeedState();
    await replaceWorkspaceData(workspaceId, seeded);
    return seeded;
  }

  const ws = wsRows[0];
  const [acctRows, offerRows, auditRows, outboxRows] = await Promise.all([
    sbFetch<AccountRow[]>(
      `renewpilot_accounts?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=sort_order.asc`
    ),
    sbFetch<OfferRow[]>(
      `renewpilot_offers?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=created_at.desc`
    ),
    sbFetch<AuditRow[]>(
      `renewpilot_audit_log?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=timestamp.desc&limit=80`
    ),
    sbFetch<OutboxRow[]>(
      `renewpilot_outbox?workspace_id=eq.${encodeURIComponent(workspaceId)}&order=timestamp.desc&limit=50`
    ),
  ]);

  const assembled: RenewAppState = {
    version: ws.version,
    accounts: acctRows.map(fromAccountRow),
    offers: offerRows.map(fromOfferRow),
    policy: ws.policy,
    auditLog: auditRows.map(fromAuditRow),
    outbox: outboxRows.map(fromOutboxRow),
    metrics: ws.metrics,
  };

  const validated = RenewAppStateSchema.safeParse(assembled);
  if (!validated.success) {
    const seeded = createSeedState();
    await replaceWorkspaceData(workspaceId, seeded);
    return seeded;
  }

  return validated.data;
}

export async function mutateWorkspaceInSupabase(
  rawWorkspaceId: string | undefined,
  action:
    | { type: "submit_offer"; payload: SubmitOfferPayload }
    | {
        type: "decide_offer";
        offerId: string;
        decision: VpDecisionAction;
        decidedBy?: string;
        counterCommercialDiscountPercent?: number;
        note?: string;
      }
    | { type: "update_policy"; policy: RevOpsPolicy }
    | { type: "add_account"; account: Omit<AccountContract, "id"> }
    | { type: "update_outbox_status"; outboxId: string; deliveryStatus: OutboxMessage["deliveryStatus"] }
    | { type: "reset_workspace" }
): Promise<{ state: RenewAppState; createdOffer?: RenewalOffer }> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);

  if (action.type === "reset_workspace") {
    const seeded = createSeedState();
    await replaceWorkspaceData(workspaceId, seeded);
    return { state: seeded };
  }

  const current = await loadWorkspaceFromSupabase(workspaceId);

  if (action.type === "submit_offer") {
    const { nextState, createdOffer } = applySubmitOffer(current, action.payload);
    await replaceWorkspaceData(workspaceId, nextState);
    return { state: nextState, createdOffer };
  }

  if (action.type === "decide_offer") {
    const { nextState } = applyDecideOffer(current, {
      offerId: action.offerId,
      decision: action.decision,
      decidedBy: action.decidedBy,
      counterCommercialDiscountPercent: action.counterCommercialDiscountPercent,
      note: action.note,
    });
    await replaceWorkspaceData(workspaceId, nextState);
    return { state: nextState };
  }

  if (action.type === "update_policy") {
    const nextState = applyUpdatePolicy(current, action.policy);
    await replaceWorkspaceData(workspaceId, nextState);
    return { state: nextState };
  }

  if (action.type === "add_account") {
    const nextState = applyAddAccount(current, action.account);
    await replaceWorkspaceData(workspaceId, nextState);
    return { state: nextState };
  }

  const nextState = applyUpdateOutboxStatus(current, action.outboxId, action.deliveryStatus);
  await replaceWorkspaceData(workspaceId, nextState);
  return { state: nextState };
}
