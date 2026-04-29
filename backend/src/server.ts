/**
 * OP Financial Group — Backend-for-Frontend (BFF)
 * 
 * Connects the OP customer portal frontend to Camunda 8 SaaS.
 * 
 * Architecture (per Camunda task application guidance):
 *   Frontend (React)  →  BFF (this server)  →  Camunda 8 SaaS Orchestration Cluster REST API
 * 
 * This BFF handles:
 *   1. OAuth2 token acquisition & caching for Camunda SaaS
 *   2. Starting process instances (customer-details-update, loan-application, money-transfer)
 *   3. Querying process instance status & history
 *   4. Querying & completing user tasks
 *   5. Idempotency protection for process starts
 *   6. Retry/backoff for transient 429 backpressure
 *   7. Payload validation & mapping
 */

import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import crypto from "crypto";
import multer from "multer";
import type { Server } from "http";
import { createComplianceRoutes } from "./compliance-routes.js";

// ═══════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════

interface CamundaConfig {
  /** Camunda SaaS cluster REST API base URL (e.g. https://<region>.zeebe.camunda.io/<clusterId>/v2) */
  baseUrl: string;
  /** OAuth2 token endpoint (e.g. https://login.cloud.camunda.io/oauth/token) */
  oauthUrl: string;
  /** Client ID from Camunda Console API client */
  clientId: string;
  /** Client secret from Camunda Console API client */
  clientSecret: string;
  /** Token audience (e.g. zeebe.camunda.io) */
  audience: string;
}

const config: CamundaConfig = {
  // ──────────────────────────────────────────────────────────────
  // ▼ CONFIGURE THESE for your Camunda 8 SaaS cluster ▼
  // Create an API client in Camunda Console → Organization → API Clients
  // Grant scopes: Zeebe, Operate (for queries), Tasklist (for user tasks)
  // ──────────────────────────────────────────────────────────────
  baseUrl:      process.env.CAMUNDA_BASE_URL      || "https://bru-2.zeebe.camunda.io/YOUR_CLUSTER_ID/v2",
  oauthUrl:     process.env.CAMUNDA_OAUTH_URL     || "https://login.cloud.camunda.io/oauth/token",
  clientId:     process.env.CAMUNDA_CLIENT_ID     || "YOUR_CLIENT_ID",
  clientSecret: process.env.CAMUNDA_CLIENT_SECRET || "YOUR_CLIENT_SECRET",
  audience:     process.env.CAMUNDA_TOKEN_AUDIENCE || "zeebe.camunda.io",
};

const HOST = process.env.HOST || "localhost";
const PORT = parseInt(process.env.PORT || "3001", 10);
const MOCK_SERVICES_BASE_URL = process.env.MOCK_SERVICES_BASE_URL || "http://localhost:4000";

interface RuntimeBinding {
  host: string;
  port: number;
}

function sanitizeRuntimeBinding(input: unknown): RuntimeBinding {
  const source = (input && typeof input === "object") ? (input as Record<string, unknown>) : {};
  const rawHost = String(source.host || "").trim();
  const rawPort = String(source.port || "").trim();

  let host = rawHost || "localhost";
  let port = Number.parseInt(rawPort || "3001", 10);

  if (/^https?:\/\//i.test(host)) {
    try {
      const parsed = new URL(host);
      host = parsed.hostname || "localhost";
      if (!rawPort && parsed.port) {
        const parsedPort = Number.parseInt(parsed.port, 10);
        if (Number.isInteger(parsedPort)) port = parsedPort;
      }
    } catch {
      host = "localhost";
      port = 3001;
    }
  } else {
    host = host
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .trim() || "localhost";

    if (host.includes(":")) {
      const [hostPart, portPart] = host.split(":");
      host = hostPart || "localhost";
      if (!rawPort && portPart) {
        const parsedPort = Number.parseInt(portPart, 10);
        if (Number.isInteger(parsedPort)) port = parsedPort;
      }
    }
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    port = 3001;
  }

  return { host, port };
}

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:5173",
];

function parseAllowedOrigins(): string[] {
  const fromList = (process.env.FRONTEND_URLS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  const fromSingle = process.env.FRONTEND_URL?.trim();

  return Array.from(
    new Set([
      ...DEFAULT_ALLOWED_ORIGINS,
      ...fromList,
      ...(fromSingle ? [fromSingle] : []),
    ])
  );
}

const allowedOrigins = parseAllowedOrigins();

// Valid process IDs accepted from the frontend
const ALLOWED_PROCESSES = [
  "customer-details-update",
  "loan-application",
  "money-transfer",
  "b2b-customer-onboarding",
] as const;

type ProcessId = (typeof ALLOWED_PROCESSES)[number];

// Map UI process IDs to BPMN process definition IDs
// (the UI uses "money-transfer" but the BPMN is "payment-transfer")
const BPMN_PROCESS_MAP: Record<ProcessId, string> = {
  "money-transfer": "payment-transfer",
  "loan-application": "loan-application",
  "customer-details-update": "customer-details-update",
  "b2b-customer-onboarding": "b2b-customer-onboarding",
};

// Map Camunda process status variables to dashboard display states
// Used by ComplianceOps dashboard to render case status badges
const PROCESS_STATUS_MAP: Record<string, { displayState: string; displayLabel: string }> = {
  "SUBMITTED": { displayState: "OPEN", displayLabel: "Submitted" },
  "COMPANY_IN_REVIEW": { displayState: "IN_REVIEW", displayLabel: "Company In Review" },
  "OFFICERS_IN_REVIEW": { displayState: "IN_REVIEW", displayLabel: "Officers In Review" },
  "ADDITIONAL_CHECKS": { displayState: "ESCALATED", displayLabel: "Additional Checks Required" },
  "APPROVED": { displayState: "RESOLVED", displayLabel: "Approved" },
  "REJECTED": { displayState: "REJECTED", displayLabel: "Rejected" },
  "WELCOME_PACK_SENT": { displayState: "RESOLVED", displayLabel: "Welcome Pack Sent" },
};

// ═══════════════════════════════════════════════════════════════════
// VARIABLE ENRICHMENT
// Derives DMN-required variables that the frontend doesn't supply.
// In production, these would query core banking / CRM systems.
// ═══════════════════════════════════════════════════════════════════

// High-risk country list (EU AML high-risk third countries + FATF)
const HIGH_RISK_COUNTRIES = new Set([
  "AF", "MM", "SY", "YE", "KP", "IR", "ML", "SS", "HT", "VU",
  "JM", "PK", "NI", "TZ", "PH", "BF", "CM", "NG", "ZA", "VE",
]);
const MEDIUM_RISK_COUNTRIES = new Set([
  "AE", "TR", "MT", "CN", "RU", "BY", "KZ", "UA",
]);

function deriveCountryRisk(iban?: string): string {
  if (!iban || iban.length < 2) return "LOW";
  const countryCode = iban.replace(/\s/g, "").substring(0, 2).toUpperCase();
  if (HIGH_RISK_COUNTRIES.has(countryCode)) return "HIGH";
  if (MEDIUM_RISK_COUNTRIES.has(countryCode)) return "MEDIUM";
  return "LOW";
}

function detectSensitiveField(formData: Record<string, unknown>): string {
  // Compare which fields were submitted to determine the most sensitive change
  if (formData.taxResidency !== undefined) return "taxResidency";
  if (formData.address && typeof formData.address === "string" &&
      formData.address.toLowerCase().includes("p.o. box")) return "addressToPoBox";
  if (formData.companyName !== undefined || formData.name !== undefined) return "name";
  if (formData.address !== undefined) return "address";
  if (formData.email !== undefined && formData.phone === undefined) return "email";
  if (formData.phone !== undefined) return "phone";
  return "other";
}

interface EnrichedVariables {
  destinationCountryRisk?: string;
  isNewBeneficiary?: boolean;
  amount?: number;
  sensitiveFieldChanged?: string;
  recentChangeCount?: number;
}

async function enrichVariables(
  processId: ProcessId,
  formData: Record<string, unknown>,
  _customerId: string,
): Promise<EnrichedVariables> {
  const enriched: EnrichedVariables = {};

  if (processId === "money-transfer") {
    // Derive country risk from beneficiary IBAN
    enriched.destinationCountryRisk = deriveCountryRisk(formData.beneficiary as string);
    // In production: query transaction history to check if beneficiary is new
    enriched.isNewBeneficiary = true; // Conservative default; replace with real lookup
    enriched.amount = Number(formData.amount) || 0;
  }

  if (processId === "loan-application") {
    enriched.amount = Number(formData.amount) || 0;
  }

  if (processId === "customer-details-update") {
    enriched.sensitiveFieldChanged = detectSensitiveField(formData);
    // In production: query how many detail changes this customer made in last 90 days
    enriched.recentChangeCount = 0; // Placeholder; replace with real lookup
  }

  return enriched;
}

// ═══════════════════════════════════════════════════════════════════
// OAUTH2 TOKEN MANAGER
// ═══════════════════════════════════════════════════════════════════

interface TokenCache {
  accessToken: string;
  expiresAt: number; // epoch ms
}

let tokenCache: TokenCache | null = null;

/**
 * Acquire an OAuth2 access token from Camunda SaaS using client_credentials grant.
 * Tokens are cached in memory and refreshed 60s before expiry.
 */
async function getAccessToken(): Promise<string> {
  const now = Date.now();

  // Return cached token if still valid (with 60s buffer)
  if (tokenCache && tokenCache.expiresAt - 60_000 > now) {
    return tokenCache.accessToken;
  }

  console.log("[OAuth] Requesting new access token...");

  const res = await fetch(config.oauthUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      audience: config.audience,
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`OAuth token request failed (${res.status}): ${body}`);
  }

  const data = await res.json() as { access_token: string; expires_in: number };

  tokenCache = {
    accessToken: data.access_token,
    expiresAt: now + data.expires_in * 1000,
  };

  console.log(`[OAuth] Token acquired, expires in ${data.expires_in}s`);
  return tokenCache.accessToken;
}

// ═══════════════════════════════════════════════════════════════════
// CAMUNDA API CLIENT (with retry/backoff)
// ═══════════════════════════════════════════════════════════════════

interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
}

/**
 * Make an authenticated request to the Camunda Orchestration Cluster REST API.
 * Handles 429 backpressure with exponential backoff + jitter.
 */
export async function camundaFetch(
  path: string,
  options: RequestInit = {},
  retry: RetryOptions = {}
): Promise<globalThis.Response> {
  const { maxRetries = 3, baseDelayMs = 500 } = retry;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const token = await getAccessToken();

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);

    const isMultipartForm =
      typeof FormData !== "undefined" &&
      options.body instanceof FormData;

    // Let fetch/runtime set multipart boundaries automatically for FormData bodies.
    if (!isMultipartForm && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const res = await fetch(`${config.baseUrl}${path}`, {
      ...options,
      headers,
    });

    // Handle backpressure (429) with retry
    if (res.status === 429 && attempt < maxRetries) {
      const retryAfter = res.headers.get("Retry-After");
      const delay = retryAfter
        ? parseInt(retryAfter, 10) * 1000
        : baseDelayMs * Math.pow(2, attempt) + Math.random() * 500;
      console.warn(`[Camunda] 429 backpressure, retrying in ${Math.round(delay)}ms (attempt ${attempt + 1}/${maxRetries})`);
      await new Promise((r) => setTimeout(r, delay));
      continue;
    }

    // Handle token expiry mid-request (401) — refresh and retry once
    if (res.status === 401 && attempt === 0) {
      console.warn("[Camunda] 401 received, clearing token cache and retrying...");
      tokenCache = null;
      continue;
    }

    return res;
  }

  throw new Error(`Camunda API request to ${path} failed after ${maxRetries} retries`);
}

// ═══════════════════════════════════════════════════════════════════
// IDEMPOTENCY STORE (in-memory; use Redis/DB in production)
// ═══════════════════════════════════════════════════════════════════

interface IdempotencyEntry {
  processInstanceKey: string;
  referenceNumber: string;
  applicationId: string;
  createdAt: number;
}

const idempotencyStore = new Map<string, IdempotencyEntry>();

// Clean up entries older than 24h every hour
setInterval(() => {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [key, entry] of idempotencyStore) {
    if (entry.createdAt < cutoff) idempotencyStore.delete(key);
  }
}, 60 * 60 * 1000);

// ═══════════════════════════════════════════════════════════════════
// PAYLOAD VALIDATION
// ═══════════════════════════════════════════════════════════════════

interface ProcessStartRequest {
  processId: ProcessId;
  persona: "retail" | "business";
  customerId: string;
  formData: Record<string, unknown>;
  idempotencyKey?: string;
}

function validateProcessStartRequest(body: unknown): ProcessStartRequest {
  const b = body as Record<string, unknown>;

  if (!b || typeof b !== "object") {
    throw new ValidationError("Request body must be a JSON object");
  }

  if (!ALLOWED_PROCESSES.includes(b.processId as ProcessId)) {
    throw new ValidationError(
      `Invalid processId. Allowed: ${ALLOWED_PROCESSES.join(", ")}`
    );
  }

  if (!["retail", "business"].includes(b.persona as string)) {
    throw new ValidationError("persona must be 'retail' or 'business'");
  }

  if (!b.customerId || typeof b.customerId !== "string") {
    throw new ValidationError("customerId is required");
  }

  if (!b.formData || typeof b.formData !== "object") {
    throw new ValidationError("formData must be an object");
  }

  return b as unknown as ProcessStartRequest;
}

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

// ═══════════════════════════════════════════════════════════════════
// EXPRESS APP
// ═══════════════════════════════════════════════════════════════════

const app = express();
let activeBinding: RuntimeBinding = sanitizeRuntimeBinding({ host: HOST, port: PORT });
let activeServer: Server | null = null;
let rebindInProgress = false;

function createListeningServer(binding: RuntimeBinding): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(binding.port, binding.host, () => {
      console.log(`
╔══════════════════════════════════════════════════════════╗
║  OP Financial Group — BFF Server                        ║
║  Host: ${binding.host.padEnd(48)}║
║  Port: ${String(binding.port).padEnd(48)}║
║  Camunda: ${config.baseUrl.substring(0, 45).padEnd(45)} ║
╚══════════════════════════════════════════════════════════╝
  `);
      console.log(`[BFF] Listening on http://${binding.host}:${binding.port}`);
      console.log(`[CORS] Allowed origins: ${allowedOrigins.join(", ")}`);

      // Validate config on startup
      if (config.clientId === "YOUR_CLIENT_ID") {
        console.warn(
          "\n⚠️  Camunda credentials not configured!\n" +
          "   Set environment variables or update config in server.ts.\n" +
          "   See README.md for setup instructions.\n"
        );
      }

      resolve(server);
    });

    server.on("error", (err) => {
      reject(err);
    });
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (curl, Postman, server-to-server) without Origin header.
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
  })
);
app.use(express.json());

// Configure multer for file uploads (store in memory for direct forwarding to Camunda)
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
});

interface UploadManifestEntry {
  slot: string;
  category?: string;
  officerId?: string;
  label?: string;
}

// Request logging
app.use((req: Request, _res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ───────────────────────────────────────────────────────────────
// Health check
// ───────────────────────────────────────────────────────────────

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    service: "op-portal-bff",
    camundaBaseUrl: config.baseUrl.replace(/\/v2$/, "/***"),
    timestamp: new Date().toISOString(),
  });
});

// ───────────────────────────────────────────────────────────────
// POST /api/process/start — Start a Camunda process instance
// ───────────────────────────────────────────────────────────────

app.post("/api/process/start", async (req: Request, res: Response) => {
  try {
    // 1. Validate
    const payload = validateProcessStartRequest(req.body);

    // 2. Idempotency check
    const idempotencyKey =
      payload.idempotencyKey ||
      `${payload.processId}-${payload.customerId}-${crypto
        .createHash("sha256")
        .update(JSON.stringify(payload.formData))
        .digest("hex")
        .substring(0, 16)}`;

    const existing = idempotencyStore.get(idempotencyKey);
    if (existing) {
      console.log(`[Idempotency] Returning cached result for key: ${idempotencyKey}`);
      return res.json({
        processInstanceKey: existing.processInstanceKey,
        referenceNumber: existing.referenceNumber,
        applicationId: existing.applicationId,
        status: "SUBMITTED",
        cached: true,
      });
    }

    // 3. Enrich variables with DMN-required fields the frontend doesn't supply
    const enriched = await enrichVariables(payload.processId, payload.formData as Record<string, unknown>, payload.customerId);

    // 4. Build Camunda variables
    const referenceNumber = `REQ-${new Date().getFullYear()}-${String(
      Math.floor(Math.random() * 9999)
    ).padStart(4, "0")}`;

    // Generate unique applicationId for correlation
    const applicationId = crypto.randomUUID();

    const variables = {
      persona: payload.persona,
      customerId: payload.customerId,
      applicationId,
      sessionId: req.headers["x-session-id"] || `sess_${crypto.randomUUID()}`,
      submittedAt: new Date().toISOString(),
      channel: "web-portal",
      requestType: payload.processId,
      referenceNumber,
      formData: payload.formData,
      // Enriched variables for DMN evaluation
      ...enriched,
      uiContext: {
        locale: (req.headers["accept-language"] || "fi-FI").split(",")[0],
        deviceType: req.headers["x-device-type"] || "desktop",
        sourcePage: `/${payload.processId}`,
      },
      // Initialize audit trail
      auditTrail: [{
        timestamp: new Date().toISOString(),
        actor: "System",
        action: "Request submitted",
        detail: `${payload.processId} submitted via web portal by ${payload.customerId} (${payload.persona})`,
      }],
    };

    // 5. Map UI process ID to BPMN process definition ID
    const bpmnProcessId = BPMN_PROCESS_MAP[payload.processId];

    // 6. Start process via message publication (aligns with BPMN message start events)
    //    POST /v2/messages/publication
    //    See: https://docs.camunda.io/docs/apis-tools/orchestration-cluster-api-rest/specifications/publish-message/
    const messageNameMap: Record<string, string> = {
      "payment-transfer": "msg-payment-transfer-requested",
      "loan-application": "msg-loan-application-submitted",
      "customer-details-update": "msg-customer-details-update-requested",
      "b2b-customer-onboarding": "msg-b2b-application-received",
    };
    const messageName = messageNameMap[bpmnProcessId];

    let camundaRes: globalThis.Response;

    if (messageName) {
      // Preferred: start via message (matches BPMN message start events)
      // Use applicationId as correlationKey for efficient dashboard queries
      camundaRes = await camundaFetch("/messages/publication", {
        method: "POST",
        body: JSON.stringify({
          name: messageName,
          correlationKey: applicationId,
          variables,
        }),
      });
    } else {
      // Fallback: direct process instance creation
      camundaRes = await camundaFetch("/process-instances", {
        method: "POST",
        body: JSON.stringify({
          processDefinitionId: bpmnProcessId,
          variables,
          awaitCompletion: false,
        }),
      });
    }

    if (!camundaRes.ok) {
      const errBody = await camundaRes.text();
      console.error(`[Camunda] Process start failed (${camundaRes.status}): ${errBody}`);

      if (camundaRes.status === 404) {
        return res.status(404).json({
          error: "PROCESS_NOT_FOUND",
          message: `Process '${bpmnProcessId}' not deployed in Camunda. Deploy the BPMN first.`,
        });
      }

      return res.status(502).json({
        error: "CAMUNDA_ERROR",
        message: "Failed to start process in Camunda",
        details: camundaRes.status,
      });
    }

    const result = await camundaRes.json() as {
      processInstanceKey: string;
      processDefinitionId: string;
      processDefinitionKey: string;
    };

    console.log(`[Camunda] Process instance started: ${result.processInstanceKey}`);

    // 5. Cache for idempotency
    idempotencyStore.set(idempotencyKey, {
      processInstanceKey: result.processInstanceKey,
      referenceNumber,
      applicationId,
      createdAt: Date.now(),
    });

    // 6. Return to frontend
    return res.status(201).json({
      processInstanceKey: result.processInstanceKey,
      processDefinitionId: result.processDefinitionId,
      referenceNumber,
      applicationId,
      status: "SUBMITTED",
    });
  } catch (err) {
    if (err instanceof ValidationError) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: err.message });
    }
    console.error("[BFF] Unexpected error:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR", message: "An internal error occurred" });
  }
});

// ───────────────────────────────────────────────────────────────
// GET /api/process/:key — Get a process instance by key
// ───────────────────────────────────────────────────────────────

app.get("/api/process/:key", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;

    // GET /v2/process-instances/{processInstanceKey}
    const camundaRes = await camundaFetch(`/process-instances/${key}`);

    if (!camundaRes.ok) {
      if (camundaRes.status === 404) {
        return res.status(404).json({ error: "NOT_FOUND", message: "Process instance not found" });
      }
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const instance = await camundaRes.json();
    return res.json(instance);
  } catch (err) {
    console.error("[BFF] Error fetching process instance:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// POST /api/process/search — Search process instances
// Query submitted requests for the status/activity panel
// ───────────────────────────────────────────────────────────────

app.post("/api/process/search", async (req: Request, res: Response) => {
  try {
    const { customerId, processDefinitionId, state, page = 0, size = 20 } = req.body;

    // POST /v2/process-instances/search
    // Uses the unified Query API available from Camunda 8.8+
    const filter: Record<string, unknown> = {};
    if (customerId) {
      // Filter by variable — requires the variable to be indexed
      filter.variables = [{ name: "customerId", value: customerId }];
    }
    if (processDefinitionId) {
      filter.processDefinitionId = processDefinitionId;
    }
    if (state) {
      filter.state = state; // ACTIVE, COMPLETED, CANCELED, INCIDENT
    }

    const camundaRes = await camundaFetch("/process-instances/search", {
      method: "POST",
      body: JSON.stringify({
        filter,
        sort: [{ field: "startDate", order: "DESC" }],
        page: { from: page * size, limit: size },
      }),
    });

    if (!camundaRes.ok) {
      const errBody = await camundaRes.text();
      console.error(`[Camunda] Search failed (${camundaRes.status}): ${errBody}`);
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const result = await camundaRes.json();
    return res.json(result);
  } catch (err) {
    console.error("[BFF] Error searching process instances:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// GET /api/process/by-application/:applicationId — Find process by applicationId
// Used by ComplianceOps dashboard for task correlation
// Makes 1 API call using correlationKey (most efficient)
// ───────────────────────────────────────────────────────────────

app.get("/api/process/by-application/:applicationId", async (req: Request, res: Response) => {
  try {
    const { applicationId } = req.params;

    // POST /v2/process-instances/search
    // Query by applicationId variable (which was set to the same UUID used as correlationKey)
    const camundaRes = await camundaFetch("/process-instances/search", {
      method: "POST",
      body: JSON.stringify({
        filter: {
          variables: [{ name: "applicationId", value: applicationId }],
        },
        sort: [{ field: "startDate", order: "DESC" }],
      }),
    });

    if (!camundaRes.ok) {
      const errBody = await camundaRes.text();
      console.error(`[Camunda] Process query failed (${camundaRes.status}): ${errBody}`);
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const result = await camundaRes.json();
    const instance = result.items?.[0];

    if (!instance) {
      return res.status(404).json({
        error: "NOT_FOUND",
        message: `No process instance found for applicationId: ${applicationId}`,
      });
    }

    // Return core metadata for dashboard
    return res.json({
      processInstanceKey: instance.processInstanceKey,
      processDefinitionId: instance.processDefinitionId,
      processDefinitionKey: instance.processDefinitionKey,
      state: instance.state,
      startDate: instance.startDate,
      endDate: instance.endDate,
      hasIncident: instance.hasIncident,
    });
  } catch (err) {
    console.error("[BFF] Error querying process by applicationId:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// POST /api/tasks/search — Search user tasks for current user
// For future integration when BPMN processes include user tasks
// ───────────────────────────────────────────────────────────────

app.post("/api/tasks/search", async (req: Request, res: Response) => {
  try {
    const { assignee, state = "CREATED", processDefinitionId, page = 0, size = 20 } = req.body;

    // POST /v2/user-tasks/search
    const filter: Record<string, unknown> = { state };
    if (assignee) filter.assignee = assignee;
    if (processDefinitionId) filter.processDefinitionId = processDefinitionId;

    const camundaRes = await camundaFetch("/user-tasks/search", {
      method: "POST",
      body: JSON.stringify({
        filter,
        sort: [{ field: "creationDate", order: "DESC" }],
        page: { from: page * size, limit: size },
      }),
    });

    if (!camundaRes.ok) {
      const errBody = await camundaRes.text();
      console.error(`[Camunda] Task search failed (${camundaRes.status}): ${errBody}`);
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const result = await camundaRes.json();
    return res.json(result);
  } catch (err) {
    console.error("[BFF] Error searching tasks:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// GET /api/tasks/:key — Get a single user task
// ───────────────────────────────────────────────────────────────

app.get("/api/tasks/:key", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;

    // GET /v2/user-tasks/{userTaskKey}
    const camundaRes = await camundaFetch(`/user-tasks/${key}`);

    if (!camundaRes.ok) {
      if (camundaRes.status === 404) {
        return res.status(404).json({ error: "NOT_FOUND" });
      }
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const task = await camundaRes.json();
    return res.json(task);
  } catch (err) {
    console.error("[BFF] Error fetching task:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// POST /api/tasks/:key/complete — Complete a user task
// ───────────────────────────────────────────────────────────────

app.post("/api/tasks/:key/complete", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;
    const { variables = {} } = req.body;

    // POST /v2/user-tasks/{userTaskKey}/completion
    const camundaRes = await camundaFetch(`/user-tasks/${key}/completion`, {
      method: "POST",
      body: JSON.stringify({ variables }),
    });

    if (!camundaRes.ok) {
      const errBody = await camundaRes.text();
      console.error(`[Camunda] Task complete failed (${camundaRes.status}): ${errBody}`);

      if (camundaRes.status === 409) {
        return res.status(409).json({
          error: "TASK_CONFLICT",
          message: "Task already completed or assigned to another user",
        });
      }
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    return res.status(204).send();
  } catch (err) {
    console.error("[BFF] Error completing task:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// POST /api/tasks/:key/assign — Assign/claim a user task
// ───────────────────────────────────────────────────────────────

app.post("/api/tasks/:key/assign", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;
    const { assignee } = req.body;

    if (!assignee || typeof assignee !== "string" || !assignee.trim()) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "assignee is required" });
    }

    const rawAssignee = assignee.trim();
    const normalizedAssignee = rawAssignee
      .toLowerCase()
      .replace(/\s+/g, ".")
      .replace(/[^a-z0-9._-]/g, "");

    const assigneeCandidates = Array.from(new Set([rawAssignee, normalizedAssignee].filter(Boolean)));

    let lastStatus = 502;
    let lastError = "CAMUNDA_ERROR";
    let lastMessage = "Task assignment failed";

    for (const candidate of assigneeCandidates) {
      // POST /v2/user-tasks/{userTaskKey}/assignment
      const camundaRes = await camundaFetch(`/user-tasks/${key}/assignment`, {
        method: "POST",
        body: JSON.stringify({ assignee: candidate }),
      });

      if (camundaRes.ok) {
        return res.status(204).send();
      }

      const errBody = await camundaRes.text();
      console.error(`[Camunda] Task assign failed (${camundaRes.status}, assignee=${candidate}): ${errBody}`);

      lastStatus = camundaRes.status;
      lastError = camundaRes.status === 409 ? "TASK_CONFLICT" : "CAMUNDA_ERROR";
      lastMessage = camundaRes.status === 409
        ? "Task already assigned or not claimable"
        : `Camunda assignment failed for assignee '${candidate}'`;

      // Stop retries on conflict or permission issues.
      if (camundaRes.status === 401 || camundaRes.status === 403 || camundaRes.status === 409) {
        break;
      }
    }

    return res.status(lastStatus === 409 ? 409 : 502).json({
      error: lastError,
      message: lastMessage,
      assigneeTried: assigneeCandidates,
    });
  } catch (err) {
    console.error("[BFF] Error assigning task:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// DELETE /api/tasks/:key/assignee — Release/unassign a user task
// ───────────────────────────────────────────────────────────────

app.delete("/api/tasks/:key/assignee", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;

    const camundaRes = await camundaFetch(`/user-tasks/${key}/assignee`, {
      method: "DELETE",
    });

    if (!camundaRes.ok) {
      const errBody = await camundaRes.text();
      console.error(`[Camunda] Task unassign failed (${camundaRes.status}): ${errBody}`);

      if (camundaRes.status === 409) {
        return res.status(409).json({
          error: "TASK_CONFLICT",
          message: "Task cannot be unassigned in its current state",
        });
      }

      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    return res.status(204).send();
  } catch (err) {
    console.error("[BFF] Error unassigning task:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// GET /api/tasks/by-process/:processInstanceKey — Get all user tasks for a process
// Used by ComplianceOps dashboard to display tasks in process detail view
// ───────────────────────────────────────────────────────────────

app.get("/api/tasks/by-process/:processInstanceKey", async (req: Request, res: Response) => {
  try {
    const { processInstanceKey } = req.params;

    // POST /v2/user-tasks/search
    // Query all tasks for a specific process instance
    const camundaRes = await camundaFetch("/user-tasks/search", {
      method: "POST",
      body: JSON.stringify({
        filter: {
          processInstanceKey,
        },
        sort: [{ field: "creationTime", order: "DESC" }],
        page: { limit: 100 },
      }),
    });

    if (!camundaRes.ok) {
      const errBody = await camundaRes.text();
      console.error(`[Camunda] Tasks query failed (${camundaRes.status}): ${errBody}`);
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const result = await camundaRes.json();
    // Return items (tasks) or empty array if none found
    return res.json({
      items: result.items || [],
      totalCount: result.items?.length || 0,
    });
  } catch (err) {
    console.error("[BFF] Error querying tasks by process:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// GET /api/process/:key/variables — Get process instance variables
// ───────────────────────────────────────────────────────────────

app.get("/api/process/:key/variables", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;

    // POST /v2/element-instances/search to find scope, or use variables endpoint
    // For simplicity, search variables via the process instance
    const camundaRes = await camundaFetch(`/variables/search`, {
      method: "POST",
      body: JSON.stringify({
        filter: { processInstanceKey: key },
        page: { limit: 100 },
      }),
    });

    if (!camundaRes.ok) {
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const result = await camundaRes.json();
    return res.json(result);
  } catch (err) {
    console.error("[BFF] Error fetching variables:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// GET /api/process/:key/flow-nodes — Get flow node instances
// For showing process progress in the UI
// ───────────────────────────────────────────────────────────────

app.get("/api/process/:key/flow-nodes", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;

    // POST /v2/element-instances/search
    const camundaRes = await camundaFetch(`/element-instances/search`, {
      method: "POST",
      body: JSON.stringify({
        filter: { processInstanceKey: key },
        sort: [{ field: "startDate", order: "ASC" }],
        page: { limit: 100 },
      }),
    });

    if (!camundaRes.ok) {
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const result = await camundaRes.json();
    return res.json(result);
  } catch (err) {
    console.error("[BFF] Error fetching flow nodes:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// GET /api/process/:key/incidents — Get incidents for a process
// ───────────────────────────────────────────────────────────────

app.get("/api/process/:key/incidents", async (req: Request, res: Response) => {
  try {
    const { key } = req.params;

    const camundaRes = await camundaFetch(`/incidents/search`, {
      method: "POST",
      body: JSON.stringify({
        filter: { processInstanceKey: key },
        page: { limit: 50 },
      }),
    });

    if (!camundaRes.ok) {
      return res.status(502).json({ error: "CAMUNDA_ERROR" });
    }

    const result = await camundaRes.json();
    return res.json(result);
  } catch (err) {
    console.error("[BFF] Error fetching incidents:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR" });
  }
});

// ───────────────────────────────────────────────────────────────
// POST /api/documents/upload — Upload documents to Camunda store
// Accepts multipart/form-data with files and returns document references
// ───────────────────────────────────────────────────────────────

app.post("/api/documents/upload", upload.array("files", 50), async (req: Request, res: Response) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "VALIDATION_ERROR", message: "No files provided" });
    }

    const files = req.files as Express.Multer.File[];
    let manifest: UploadManifestEntry[] = [];

    if (typeof req.body.manifest === "string" && req.body.manifest.trim()) {
      try {
        const parsed = JSON.parse(req.body.manifest) as unknown;
        if (!Array.isArray(parsed)) {
          return res.status(400).json({
            error: "VALIDATION_ERROR",
            message: "manifest must be a JSON array when provided",
          });
        }

        const hasValidEntries = parsed.every((entry) => {
          if (!entry || typeof entry !== "object") return false;
          const candidate = entry as Record<string, unknown>;
          return typeof candidate.slot === "string";
        });

        if (!hasValidEntries) {
          return res.status(400).json({
            error: "VALIDATION_ERROR",
            message: "manifest entries must include a slot string",
          });
        }

        manifest = parsed as UploadManifestEntry[];
      } catch {
        return res.status(400).json({
          error: "VALIDATION_ERROR",
          message: "manifest must be valid JSON when provided",
        });
      }
    }

    if (manifest.length > 0 && manifest.length !== files.length) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "manifest length must match the number of uploaded files",
      });
    }

    // 1) Upload each file independently to Camunda POST /v2/documents
    // 2) Store all individual responses temporarily as a list
    // 3) Return the list to UI for later process start payload
    const documents: Array<Record<string, unknown>> = [];
    const failures: Array<Record<string, unknown>> = [];

    for (const [index, file] of files.entries()) {
      const singleFileForm = new FormData();
      const uint8Array = new Uint8Array(file.buffer);
      const blob = new Blob([uint8Array], { type: file.mimetype });
      singleFileForm.append("file", blob, file.originalname);

      const camundaRes = await camundaFetch("/documents", {
        method: "POST",
        body: singleFileForm as any,
      });

      if (!camundaRes.ok) {
        const errBody = await camundaRes.text();
        failures.push({
          fileName: file.originalname,
          status: camundaRes.status,
          message: errBody,
        });
        continue;
      }

      const doc = await camundaRes.json() as Record<string, unknown>;
      const metadata = (doc.metadata as Record<string, unknown> | undefined) || {};
      const manifestEntry = manifest[index];

      // Ensure filename is retained for deterministic mapping on the UI side.
      documents.push({
        ...doc,
        metadata: {
          ...metadata,
          fileName:
            typeof metadata.fileName === "string"
              ? metadata.fileName
              : file.originalname,
        },
        uploadSlot: manifestEntry?.slot || null,
        uploadCategory: manifestEntry?.category || null,
        uploadOfficerId: manifestEntry?.officerId || null,
        uploadLabel: manifestEntry?.label || file.originalname,
      });
    }

    const hasDocumentId = (doc: Record<string, unknown>) => typeof doc.documentId === "string";
    if (documents.length !== files.length || !documents.every(hasDocumentId)) {
      return res.status(502).json({
        error: "DOCUMENT_UPLOAD_INCOMPLETE",
        message: "Camunda document upload did not return documentId for all files",
        documents,
        failures,
      });
    }

    return res.status(201).json({ documents, failures });
  } catch (err) {
    console.error("[BFF] Error uploading documents:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR", message: "Failed to process document upload" });
  }
});

// ───────────────────────────────────────────────────────────────
// POST /api/business-account/register — Persist new business registration
// Stores onboarding request in mock-services for now
// ───────────────────────────────────────────────────────────────

app.post("/api/business-account/register", async (req: Request, res: Response) => {
  try {
    const {
      companyName,
      businessId,
      contactName,
      email,
      phone,
      financialProducts,
      assetManagementProducts,
    } = req.body || {};

    if (!companyName || !businessId || !contactName || !email || !phone) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "companyName, businessId, contactName, email, and phone are required",
      });
    }

    const financial = Array.isArray(financialProducts) ? financialProducts : [];
    const asset = Array.isArray(assetManagementProducts) ? assetManagementProducts : [];

    if (financial.length === 0 && asset.length === 0) {
      return res.status(400).json({
        error: "VALIDATION_ERROR",
        message: "At least one product must be selected",
      });
    }

    const mockRes = await fetch(`${MOCK_SERVICES_BASE_URL}/api/business-account/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyName,
        businessId,
        contactName,
        email,
        phone,
        financialProducts: financial,
        assetManagementProducts: asset,
        source: "op-portal",
      }),
    });

    if (!mockRes.ok) {
      const errBody = await mockRes.text();
      console.error(`[Mock Services] Business registration failed (${mockRes.status}): ${errBody}`);
      return res.status(502).json({
        error: "MOCK_SERVICE_ERROR",
        message: "Business registration service unavailable",
      });
    }

    const result = await mockRes.json() as {
      registrationId: string;
      status: string;
      submittedAt: string;
    };

    return res.status(201).json(result);
  } catch (err) {
    console.error("[BFF] Error registering business account:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR", message: "Failed to register business account" });
  }
});

// POST /api/kyc/business — Submit business KYC documents
app.post("/api/kyc/business", async (req: Request, res: Response) => {
  try {
    const { companyName, companyRegNumber, industry } = req.body as Record<string, string>;
    if (!companyName || !companyRegNumber || !industry) {
      return res.status(400).json({ error: "MISSING_FIELDS", message: "companyName, companyRegNumber and industry are required" });
    }

    const mockRes = await fetch(`${MOCK_SERVICES_BASE_URL}/api/kyc/business`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companyName, companyRegNumber, industry }),
    });

    if (!mockRes.ok) {
      const errBody = await mockRes.text();
      console.error(`[Mock Services] KYC submission failed (${mockRes.status}): ${errBody}`);
      return res.status(502).json({ error: "MOCK_SERVICE_ERROR", message: "KYC service unavailable" });
    }

    const result = await mockRes.json() as {
      kycId: string;
      status: string;
      submittedAt: string;
    };
    return res.status(201).json(result);
  } catch (err) {
    console.error("[BFF] Error submitting business KYC:", err);
    return res.status(500).json({ error: "INTERNAL_ERROR", message: "Failed to submit KYC" });
  }
});

// ───────────────────────────────────────────────────────────────
// Compliance routes (compliance-routes.ts)
// ───────────────────────────────────────────────────────────────

app.use(createComplianceRoutes(camundaFetch));

// ───────────────────────────────────────────────────────────────
// Runtime backend binding controls
// ───────────────────────────────────────────────────────────────

app.get("/api/admin/backend-connection", (_req: Request, res: Response) => {
  return res.json({
    host: activeBinding.host,
    port: String(activeBinding.port),
    url: `http://${activeBinding.host}:${activeBinding.port}`,
  });
});

app.post("/api/admin/backend-connection", async (req: Request, res: Response) => {
  const nextBinding = sanitizeRuntimeBinding(req.body);

  if (nextBinding.host === activeBinding.host && nextBinding.port === activeBinding.port) {
    return res.json({
      status: "UNCHANGED",
      host: activeBinding.host,
      port: String(activeBinding.port),
      url: `http://${activeBinding.host}:${activeBinding.port}`,
    });
  }

  if (rebindInProgress) {
    return res.status(409).json({
      error: "RESTART_IN_PROGRESS",
      message: "Backend rebinding is already in progress",
    });
  }

  rebindInProgress = true;
  const previousServer = activeServer;
  const previousBinding = activeBinding;
  let shouldClosePreviousServer = false;

  try {
    const nextServer = await createListeningServer(nextBinding);
    activeServer = nextServer;
    activeBinding = nextBinding;
    shouldClosePreviousServer = true;
    rebindInProgress = false;

    return res.json({
      status: "UPDATED",
      previous: {
        host: previousBinding.host,
        port: String(previousBinding.port),
        url: `http://${previousBinding.host}:${previousBinding.port}`,
      },
      current: {
        host: activeBinding.host,
        port: String(activeBinding.port),
        url: `http://${activeBinding.host}:${activeBinding.port}`,
      },
    });
  } catch (err) {
    rebindInProgress = false;
    console.error("[BFF] Failed to rebind backend listener:", err);
    return res.status(500).json({
      error: "RESTART_FAILED",
      message: "Failed to rebind backend listener to requested host/port",
    });
  } finally {
    if (shouldClosePreviousServer && previousServer) {
      setTimeout(() => {
        closeServer(previousServer).catch((err) => {
          console.warn("[BFF] Previous listener close warning:", err);
        });
      }, 0);
    }
  }
});

// ───────────────────────────────────────────────────────────────
// Error handling
// ───────────────────────────────────────────────────────────────

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[BFF] Unhandled error:", err);
  res.status(500).json({ error: "INTERNAL_ERROR", message: "An unexpected error occurred" });
});

// ═══════════════════════════════════════════════════════════════════
// START SERVER
// ═══════════════════════════════════════════════════════════════════

createListeningServer(activeBinding)
  .then((server) => {
    activeServer = server;
  })
  .catch((err) => {
    console.error("[BFF] Failed to start server:", err);
    process.exit(1);
  });

export default app;
