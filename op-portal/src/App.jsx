import { useState, useEffect, useCallback, useMemo, useId, useRef } from "react";
import { Form as CamundaForm } from "@bpmn-io/form-js-viewer";
import "@bpmn-io/form-js-viewer/dist/assets/form-js.css";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts";

/*
 * ═══════════════════════════════════════════════════════════════════
 * OP FINANCIAL GROUP — UNIFIED PORTAL
 * Customer Banking Portal + Compliance Operations Dashboard
 * with a persistent mode switcher
 * ═══════════════════════════════════════════════════════════════════
 */

// ─── SHARED CONFIG ───
const BACKEND_TARGET_STORAGE_KEY = "op-unified-backend-target";
const COMPLIANCE_MOCK_DATA_STORAGE_KEY = "op-compliance-display-mock-data";
const DEFAULT_BACKEND_TARGET = {
  host: "localhost",
  port: "3001",
};

function parseBackendConnectionFromUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const parsed = new URL(rawUrl);
    return {
      host: `${parsed.protocol}//${parsed.hostname}`,
      port: parsed.port || DEFAULT_BACKEND_TARGET.port,
    };
  } catch {
    return null;
  }
}

function sanitizeBackendTarget(input) {
  const rawHost = String(input?.host || "").trim();
  const rawPort = String(input?.port || "").trim();

  let safeHost = rawHost || DEFAULT_BACKEND_TARGET.host;
  let safePort = rawPort || DEFAULT_BACKEND_TARGET.port;

  if (/^https?:\/\//i.test(safeHost)) {
    try {
      const parsed = new URL(safeHost);
      safeHost = `${parsed.protocol}//${parsed.hostname}`;
      if (!rawPort && parsed.port) safePort = parsed.port;
    } catch {
      safeHost = DEFAULT_BACKEND_TARGET.host;
      safePort = DEFAULT_BACKEND_TARGET.port;
    }
  } else {
    safeHost = safeHost
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .trim() || DEFAULT_BACKEND_TARGET.host;

    if (safeHost.includes(":")) {
      const [hostPart, portPart] = safeHost.split(":");
      safeHost = hostPart || DEFAULT_BACKEND_TARGET.host;
      if (!rawPort && portPart) safePort = portPart;
    }
  }

  const parsedPort = Number(safePort);
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    safePort = DEFAULT_BACKEND_TARGET.port;
  } else {
    safePort = String(parsedPort);
  }

  return { host: safeHost, port: safePort };
}

function buildBackendBaseUrl(connection) {
  const safe = sanitizeBackendTarget(connection);
  if (/^https?:\/\//i.test(safe.host)) {
    return `${safe.host}:${safe.port}`;
  }
  return `http://${safe.host}:${safe.port}`;
}

function normalizeFrontendUrlInput(rawInput) {
  const value = String(rawInput || "").trim();
  if (!value) return { ...DEFAULT_BACKEND_TARGET };

  const direct = parseBackendConnectionFromUrl(value);
  if (direct) return sanitizeBackendTarget(direct);

  const withHttp = parseBackendConnectionFromUrl(`http://${value}`);
  if (withHttp) return sanitizeBackendTarget(withHttp);

  return { ...DEFAULT_BACKEND_TARGET };
}

function formatFrontendUrlInput(connection) {
  const safe = sanitizeBackendTarget(connection);
  const hostOnly = String(safe.host || "")
    .replace(/^https?:\/\//i, "")
    .replace(/\/$/, "")
    .trim() || DEFAULT_BACKEND_TARGET.host;
  return `${hostOnly}:${safe.port}`;
}

function getBackendBaseUrl() {
  if (typeof window === "undefined") {
    return buildBackendBaseUrl(DEFAULT_BACKEND_TARGET);
  }

  try {
    const raw = window.localStorage.getItem(BACKEND_TARGET_STORAGE_KEY);
    if (raw) {
      return buildBackendBaseUrl(JSON.parse(raw));
    }
  } catch {
    // Fall through to runtime defaults.
  }

  const runtimeConfigured = parseBackendConnectionFromUrl(window.__BFF_URL__);
  return buildBackendBaseUrl(runtimeConfigured || DEFAULT_BACKEND_TARGET);
}

// ═══════════════════════════════════════════════════════════════════
//  SECTION 1: CUSTOMER PORTAL (Light theme — Nordic banking)
// ═══════════════════════════════════════════════════════════════════

const TOKENS = {
  orange: "#FF6A13", orangeLight: "#FFF3EC", orangeHover: "#E55A06",
  navy: "#00205B", navyLight: "#1A3A7A", dark: "#1B1F2A",
  text: "#2D3142", textSecondary: "#6B7280", textMuted: "#9CA3AF",
  bg: "#F7F8FA", white: "#FFFFFF", border: "#E5E7EB", borderLight: "#F0F1F4",
  success: "#059669", successBg: "#ECFDF5", warning: "#D97706", warningBg: "#FFFBEB",
  error: "#DC2626", errorBg: "#FEF2F2", info: "#2563EB", infoBg: "#EFF6FF",
  radius: "12px", radiusSm: "8px", radiusLg: "16px",
  shadow: "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
  shadowMd: "0 4px 12px rgba(0,0,0,0.08)",
  font: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  fontMono: "'JetBrains Mono', 'SF Mono', monospace",
};

const BRANDING_STORAGE_KEY = "op-unified-branding-settings";
const DEFAULT_BRANDING = {
  companyName: "OP Financial Group",
  landingTitle: "Welcome to OP Financial Group",
  logoUrl: "",
  accentColor: "#FF6A13",
};

function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }

function hexToRgb(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return { r: parseInt(clean.slice(0, 2), 16), g: parseInt(clean.slice(2, 4), 16), b: parseInt(clean.slice(4, 6), 16) };
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0")).join("")}`;
}

function adjustColor(hex, amount) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return rgbToHex({ r: rgb.r + amount, g: rgb.g + amount, b: rgb.b + amount });
}

function rgba(hex, alpha) {
  const rgb = hexToRgb(hex);
  if (!rgb) return `rgba(255,106,19,${alpha})`;
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
}

function sanitizeBranding(input) {
  const safeName = String(input?.companyName || "").trim() || DEFAULT_BRANDING.companyName;
  const safeLandingTitle = String(input?.landingTitle || "").trim() || DEFAULT_BRANDING.landingTitle;
  const safeLogo = String(input?.logoUrl || "").trim();
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(String(input?.accentColor || ""))
    ? String(input.accentColor).toUpperCase()
    : DEFAULT_BRANDING.accentColor;
  return { companyName: safeName, landingTitle: safeLandingTitle, logoUrl: safeLogo, accentColor: safeAccent };
}

function BrandMark({ branding, textColor, size = 28, fontFamily }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = branding.companyName.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || "").join("") || "OP";
  return <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
    {branding.logoUrl && !imgFailed ? (
      <img src={branding.logoUrl} alt={`${branding.companyName} logo`} onError={() => setImgFailed(true)} style={{ width: size, height: size, borderRadius: 7, objectFit: "cover", border: `1px solid ${TOKENS.border}` }} />
    ) : (
      <div style={{ width: size, height: size, borderRadius: 7, background: TOKENS.orange, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ color: TOKENS.white, fontWeight: 800, fontSize: Math.max(10, Math.floor(size * 0.42)) }}>{initials}</span>
      </div>
    )}
    <span style={{ fontWeight: 700, fontSize: 13, color: textColor, fontFamily, letterSpacing: -0.3 }}>{branding.companyName}</span>
  </div>;
}

// ─── Customer mock data ───
const MOCK_DATA = {
  retail: {
    customerId: "FI-100234567", name: "Elina Virtanen", greeting: "Hi, Elina",
    email: "elina.virtanen@email.fi", phone: "+358 40 123 4567",
    address: "Mannerheimintie 14 B 23, 00100 Helsinki", language: "Finnish",
    accounts: [
      { id: "FI21 5000 0120 3456 78", name: "Main Account", type: "Current Account", balance: "12 456,78", currency: "EUR" },
      { id: "FI85 5000 0150 9876 54", name: "Savings Account", type: "Savings Account", balance: "45 230,00", currency: "EUR" },
    ],
    recentActivity: [
      { id: 1, desc: "K-Citymarket Helsinki", amount: "-67,45 €", date: "15.4.2026", type: "debit" },
      { id: 2, desc: "Salary — Reaktor Oy", amount: "+4 250,00 €", date: "14.4.2026", type: "credit" },
      { id: 3, desc: "Spotify Premium", amount: "-10,99 €", date: "13.4.2026", type: "debit" },
      { id: 4, desc: "HSL — Monthly pass", amount: "-62,70 €", date: "12.4.2026", type: "debit" },
      { id: 5, desc: "Transfer to savings", amount: "-500,00 €", date: "10.4.2026", type: "debit" },
    ],
  },
  business: {
    customerId: "FI-BIZ-00456789", name: "Nordic Solutions Oy", contactPerson: "Markus Korhonen",
    greeting: "Hi, Markus", email: "markus.korhonen@nordicsolutions.fi", phone: "+358 50 987 6543",
    address: "Aleksanterinkatu 52, 00100 Helsinki", vatId: "FI28765432", businessId: "2876543-2", language: "Finnish",
    accounts: [
      { id: "FI33 5000 0180 1234 56", name: "Business Account", type: "Business Current Account", balance: "128 934,56", currency: "EUR" },
      { id: "FI44 5000 0190 5678 90", name: "Treasury Account", type: "Corporate Treasury", balance: "540 000,00", currency: "EUR" },
    ],
    recentActivity: [
      { id: 1, desc: "Supplier payment — Tieto Oyj", amount: "-24 500,00 €", date: "15.4.2026", type: "debit" },
      { id: 2, desc: "Client invoice — ABB Finland", amount: "+85 000,00 €", date: "14.4.2026", type: "credit" },
      { id: 3, desc: "VAT payment Q1", amount: "-12 340,00 €", date: "11.4.2026", type: "debit" },
      { id: 4, desc: "Payroll — April 2026", amount: "-67 800,00 €", date: "10.4.2026", type: "debit" },
      { id: 5, desc: "Client invoice — Wärtsilä", amount: "+42 000,00 €", date: "08.4.2026", type: "credit" },
    ],
  },
};

// ─── BFF client ───
const CamundaBFF = {
  async startProcess(processId, variables) {
    const res = await fetch(`${getBackendBaseUrl()}/api/process/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Session-Id": sessionStorage.getItem("op-session-id") || `sess_${Date.now()}`, "X-Device-Type": window.innerWidth < 768 ? "mobile" : "desktop" },
      body: JSON.stringify({ processId, persona: variables.persona, customerId: variables.customerId, formData: variables.formData }),
    });
    if (!res.ok) throw new Error("Process start failed");
    return res.json();
  },
  async searchRequests(customerId) {
    try {
      const res = await fetch(`${getBackendBaseUrl()}/api/process/search`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId, size: 20 }) });
      if (!res.ok) return null;
      return res.json();
    } catch { return null; }
  },
  async uploadDocuments(items) {
    const formData = new FormData();
    const uploadItems = items.map((item, index) => {
      if (item instanceof File) {
        return {
          file: item,
          slot: `file-${index}`,
          category: "generic",
          label: item.name,
        };
      }

      return {
        file: item.file,
        slot: item.slot || `file-${index}`,
        category: item.category || "generic",
        officerId: item.officerId || null,
        label: item.label || item.file?.name || `file-${index}`,
      };
    }).filter((item) => item.file instanceof File);

    uploadItems.forEach((item) => formData.append("files", item.file));
    formData.append("manifest", JSON.stringify(uploadItems.map(({ slot, category, officerId, label }) => ({ slot, category, officerId, label }))));

    const res = await fetch(`${getBackendBaseUrl()}/api/documents/upload`, { method: "POST", body: formData });
    if (!res.ok) throw new Error(`Upload failed (${res.status})`);
    return res.json();
  },
  async registerBusinessAccount(payload) {
    const res = await fetch(`${getBackendBaseUrl()}/api/business-account/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let message = `Registration failed (${res.status})`;
      try {
        const body = await res.json();
        if (body?.message) message = body.message;
      } catch {
        // ignore JSON parsing errors and keep default message
      }
      throw new Error(message);
    }

    return res.json();
  },
};

const FALLBACK_REQUESTS = [
  { id: "REQ-2026-0412", type: "Money Transfer", status: "Completed", date: "12.4.2026", amount: "500,00 €" },
  { id: "REQ-2026-0389", type: "Detail Change", status: "Completed", date: "05.4.2026", amount: null },
  { id: "REQ-2026-0401", type: "Loan Application", status: "In Review", date: "08.4.2026", amount: "25 000 €" },
];

function mapCamundaState(s) { return { ACTIVE: "In Review", COMPLETED: "Completed", CANCELED: "Cancelled", INCIDENT: "Awaiting Action" }[s] || "Submitted"; }

function useRequests(customerId) {
  const [requests, setRequests] = useState(FALLBACK_REQUESTS);
  useEffect(() => {
    CamundaBFF.searchRequests(customerId).then((r) => {
      if (r?.items?.length > 0) setRequests(r.items.map(i => {
        const loanAmount = i.variables?.formData?.amount || i.variables?.amount;
        const referenceNumber = i.variables?.referenceNumber || i.processInstanceKey;
        return {
          id: referenceNumber,
          type: (i.processDefinitionId || "").replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
          status: mapCamundaState(i.state),
          date: i.startDate ? new Date(i.startDate).toLocaleDateString("fi-FI") : "—",
          amount: loanAmount ? `${Number(loanAmount).toLocaleString("fi-FI")} €` : null,
        };
      }));
    });
  }, [customerId]);
  return requests;
}

// ─── Shared icons ───
const I = {
  Shield: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  User: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  Building: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22V12h6v10M8 6h.01M16 6h.01M12 6h.01M8 10h.01M16 10h.01M12 10h.01"/></svg>,
  CreditCard: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>,
  Send: () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>,
  FileText: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
  Check: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>,
  Clock: (p) => <svg width={p?.s||16} height={p?.s||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  ArrowLeft: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>,
  ArrowRight: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>,
  ChevronRight: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>,
  X: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  Home: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
  Activity: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>,
  Lock: () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>,
  Wallet: () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><circle cx="17" cy="15" r="1.5"/></svg>,
  AlertTriangle: (p) => <svg width={p?.s||16} height={p?.s||16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
  BarChart: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></svg>,
  List: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
  Search: () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
  ArrowUp: () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>,
  Globe: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg>,
  Layers: () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>,
};

// ─── Shared small components ───
function Spinner({ size = 20, color }) { return <div style={{ width: size, height: size, border: `2.5px solid ${color || "#E5E7EB"}`, borderTopColor: color ? "white" : TOKENS.orange, borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />; }

function StatusPill({ status }) {
  const m = { Submitted: { bg: TOKENS.infoBg, c: TOKENS.info }, "In Review": { bg: TOKENS.warningBg, c: TOKENS.warning }, "Awaiting Action": { bg: TOKENS.orangeLight, c: TOKENS.orange }, Completed: { bg: TOKENS.successBg, c: TOKENS.success }, Rejected: { bg: TOKENS.errorBg, c: TOKENS.error }, SUBMITTED: { bg: TOKENS.infoBg, c: TOKENS.info } };
  const s = m[status] || m.Submitted;
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: 20, fontSize: 11, fontWeight: 600, background: s.bg, color: s.c, letterSpacing: 0.2 }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: s.c }} />{status}</span>;
}

function Card({ children, style, onClick, hover }) {
  const [h, setH] = useState(false);
  return <div onClick={onClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)} style={{ background: TOKENS.white, borderRadius: TOKENS.radius, border: `1px solid ${TOKENS.border}`, padding: 24, boxShadow: h && hover ? TOKENS.shadowMd : TOKENS.shadow, transition: "all 0.2s", cursor: onClick ? "pointer" : "default", transform: h && hover ? "translateY(-2px)" : "none", ...style }}>{children}</div>;
}

function Button({ children, variant = "primary", size = "md", onClick, disabled, style, type = "button" }) {
  const [h, setH] = useState(false);
  const sz = { sm: { padding: "8px 16px", fontSize: 13 }, md: { padding: "12px 24px", fontSize: 14 }, lg: { padding: "14px 32px", fontSize: 15 } };
  const vs = { primary: { background: h ? TOKENS.orangeHover : TOKENS.orange, color: TOKENS.white }, secondary: { background: h ? TOKENS.borderLight : TOKENS.white, color: TOKENS.text, border: `1px solid ${TOKENS.border}` }, ghost: { background: h ? TOKENS.borderLight : "transparent", color: TOKENS.text }, navy: { background: h ? TOKENS.navyLight : TOKENS.navy, color: TOKENS.white } };
  return <button type={type} onClick={onClick} disabled={disabled} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, border: "none", cursor: disabled ? "not-allowed" : "pointer", fontFamily: TOKENS.font, fontWeight: 600, transition: "all 0.2s", borderRadius: TOKENS.radiusSm, opacity: disabled ? 0.5 : 1, letterSpacing: 0.2, ...sz[size], ...vs[variant], ...style }}>{children}</button>;
}

function Input({ label, value, onChange, placeholder, type = "text", required, error, hint, disabled, prefix }) {
  const [f, setF] = useState(false);
  return <div style={{ marginBottom: 20 }}>{label && <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 6, letterSpacing: 0.2 }}>{label} {required && <span style={{ color: TOKENS.orange }}>*</span>}</label>}<div style={{ position: "relative", display: "flex", alignItems: "center" }}>{prefix && <span style={{ position: "absolute", left: 14, color: TOKENS.textSecondary, fontSize: 14, fontWeight: 500 }}>{prefix}</span>}<input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} disabled={disabled} onFocus={() => setF(true)} onBlur={() => setF(false)} style={{ width: "100%", padding: prefix ? "12px 14px 12px 36px" : "12px 14px", border: `1.5px solid ${error ? TOKENS.error : f ? TOKENS.orange : TOKENS.border}`, borderRadius: TOKENS.radiusSm, fontSize: 14, fontFamily: TOKENS.font, outline: "none", transition: "border-color 0.2s", background: disabled ? TOKENS.bg : TOKENS.white, color: TOKENS.text, boxSizing: "border-box" }} /></div>{error && <p style={{ color: TOKENS.error, fontSize: 12, margin: "4px 0 0" }}>{error}</p>}{hint && !error && <p style={{ color: TOKENS.textMuted, fontSize: 12, margin: "4px 0 0" }}>{hint}</p>}</div>;
}

function Select({ label, value, onChange, options, required }) {
  return <div style={{ marginBottom: 20 }}>{label && <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 6, letterSpacing: 0.2 }}>{label} {required && <span style={{ color: TOKENS.orange }}>*</span>}</label>}<select value={value} onChange={e => onChange(e.target.value)} style={{ width: "100%", padding: "12px 14px", border: `1.5px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusSm, fontSize: 14, fontFamily: TOKENS.font, outline: "none", background: TOKENS.white, color: TOKENS.text, cursor: "pointer", boxSizing: "border-box", appearance: "none", backgroundImage: `url("data:image/svg+xml,%3Csvg width='12' height='8' viewBox='0 0 12 8' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1.5L6 6.5L11 1.5' stroke='%236B7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`, backgroundRepeat: "no-repeat", backgroundPosition: "right 14px center" }}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select></div>;
}

function Banner({ type = "success", children, onClose }) {
  const s = { success: { bg: TOKENS.successBg, border: TOKENS.success, color: "#065F46" }, error: { bg: TOKENS.errorBg, border: TOKENS.error, color: "#991B1B" }, warning: { bg: TOKENS.warningBg, border: TOKENS.warning, color: "#92400E" }, info: { bg: TOKENS.infoBg, border: TOKENS.info, color: "#1E40AF" } }[type];
  return <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", borderRadius: TOKENS.radiusSm, background: s.bg, borderLeft: `3px solid ${s.border}`, color: s.color, fontSize: 14, marginBottom: 20 }}><div style={{ flex: 1 }}>{children}</div>{onClose && <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: s.color, padding: 0 }}><I.X /></button>}</div>;
}

function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}><div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }} /><div style={{ position: "relative", background: TOKENS.white, borderRadius: TOKENS.radiusLg, padding: 32, maxWidth: 520, width: "100%", boxShadow: "0 10px 30px rgba(0,0,0,0.10)", maxHeight: "90vh", overflow: "auto" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}><h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: TOKENS.dark }}>{title}</h3><button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: TOKENS.textSecondary, padding: 4 }}><I.X /></button></div>{children}</div></div>;
}

// Since the full customer portal and compliance dashboard are very large (2200+ lines combined),
// I'm building them as compact but complete functional components below.
// Each maintains its own internal routing state.

// ═══════════════════════════════════════════════════════════════════
//  CUSTOMER PORTAL PAGES
// ═══════════════════════════════════════════════════════════════════

function CustomerHome({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const requests = useRequests(data.customerId);
  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <div style={{ marginBottom: 32 }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, color: TOKENS.dark, margin: 0, letterSpacing: -0.5 }}>{data.greeting}</h1>
      <p style={{ color: TOKENS.textSecondary, fontSize: 15, marginTop: 6, margin: "6px 0 0" }}>{persona === "retail" ? "Your personal banking overview" : "Company financial overview"}</p>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, marginBottom: 32 }}>
      {data.accounts.map(acc => <Card key={acc.id} style={{ position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", top: 0, right: 0, width: 120, height: 120, background: `radial-gradient(circle at top right, ${TOKENS.orangeLight}, transparent)`, borderRadius: "0 0 0 100%" }} />
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}><div><p style={{ fontSize: 12, fontWeight: 600, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.8, margin: 0 }}>{acc.type}</p><p style={{ fontSize: 14, fontWeight: 600, color: TOKENS.dark, margin: "4px 0 0" }}>{acc.name}</p></div><div style={{ color: TOKENS.orange }}><I.Wallet /></div></div>
        <p style={{ fontSize: 28, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.5 }}>{acc.balance} <span style={{ fontSize: 16, fontWeight: 500, color: TOKENS.textSecondary }}>{acc.currency}</span></p>
        <p style={{ fontSize: 12, color: TOKENS.textMuted, margin: 0, fontFamily: TOKENS.fontMono }}>{acc.id}</p>
      </Card>)}
    </div>
    <div style={{ marginBottom: 32 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 16px" }}>Quick actions</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        {[{ key: "details", icon: <I.FileText />, title: persona === "retail" ? "Update details" : "Company details", desc: persona === "retail" ? "Change your contact information" : "Update company contact information" },
          { key: "loan", icon: <I.CreditCard />, title: persona === "retail" ? "Apply for loan" : "Business financing", desc: persona === "retail" ? "Personal loan application" : "Apply for business financing" },
          { key: "transfer", icon: <I.Send />, title: "Transfer money", desc: persona === "retail" ? "Send between accounts or to others" : "Business payment or transfer" },
        ].map(a => <Card key={a.key} hover onClick={() => onNavigate(a.key)} style={{ cursor: "pointer" }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: TOKENS.orangeLight, display: "flex", alignItems: "center", justifyContent: "center", color: TOKENS.orange, marginBottom: 14 }}>{a.icon}</div>
          <h3 style={{ fontSize: 15, fontWeight: 700, color: TOKENS.dark, margin: "0 0 6px" }}>{a.title}</h3>
          <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: 0, lineHeight: 1.4 }}>{a.desc}</p>
          <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 14, color: TOKENS.orange, fontSize: 13, fontWeight: 600 }}>Get started <I.ArrowRight /></div>
        </Card>)}
      </div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 20 }}>
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "18px 24px", borderBottom: `1px solid ${TOKENS.borderLight}` }}><h2 style={{ fontSize: 15, fontWeight: 700, color: TOKENS.dark, margin: 0 }}>Recent activity</h2></div>
        {data.recentActivity.map((item, i) => <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 24px", borderBottom: i < data.recentActivity.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}><div><p style={{ fontSize: 14, fontWeight: 500, color: TOKENS.dark, margin: 0 }}>{item.desc}</p><p style={{ fontSize: 12, color: TOKENS.textMuted, margin: "2px 0 0" }}>{item.date}</p></div><span style={{ fontSize: 14, fontWeight: 600, color: item.type === "credit" ? TOKENS.success : TOKENS.text, fontFamily: TOKENS.fontMono }}>{item.amount}</span></div>)}
      </Card>
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "18px 24px", borderBottom: `1px solid ${TOKENS.borderLight}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2 style={{ fontSize: 15, fontWeight: 700, color: TOKENS.dark, margin: 0 }}>Submitted requests</h2><button onClick={() => onNavigate("requests")} style={{ background: "none", border: "none", color: TOKENS.orange, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: TOKENS.font }}>View all</button></div>
        {requests.slice(0, 3).map((req, i) => <div key={req.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 24px", borderBottom: i < 2 ? `1px solid ${TOKENS.borderLight}` : "none" }}><div><p style={{ fontSize: 14, fontWeight: 500, color: TOKENS.dark, margin: 0 }}>{req.type}</p><p style={{ fontSize: 12, color: TOKENS.textMuted, margin: "2px 0 0" }}>{req.id} · {req.date}</p></div><StatusPill status={req.status} /></div>)}
      </Card>
    </div>
  </div>;
}

function CustomerTransfer({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const [form, setForm] = useState({ sourceAccount: data.accounts[0].id, beneficiary: "", beneficiaryName: "", amount: "", currency: "EUR", reference: "", executionDate: new Date().toISOString().split("T")[0], ...(persona === "business" ? { approver: "", internalRef: "" } : {}) });
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});
  const set = k => v => setForm(p => ({ ...p, [k]: v }));
  const validate = () => { const e = {}; if (!form.beneficiary) e.beneficiary = "Required"; if (!form.beneficiaryName) e.beneficiaryName = "Required"; if (!form.amount || Number(form.amount) <= 0) e.amount = "Enter a valid amount"; setErrors(e); return Object.keys(e).length === 0; };

  if (result && !result.error) return <div style={{ animation: "fadeIn 0.3s ease" }}><button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}><I.ArrowLeft /> Back to overview</button><Card style={{ maxWidth: 560, textAlign: "center", padding: "48px 40px" }}><div style={{ width: 56, height: 56, borderRadius: "50%", background: TOKENS.successBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px", color: TOKENS.success }}><I.Check /></div><h2 style={{ fontSize: 22, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Transfer submitted</h2><p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px" }}>Your transfer has been submitted for processing.</p><div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 16, marginBottom: 24 }}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}><span style={{ fontSize: 13, color: TOKENS.textSecondary }}>Reference</span><span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, fontFamily: TOKENS.fontMono }}>{result.referenceNumber}</span></div><div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ fontSize: 13, color: TOKENS.textSecondary }}>Status</span><StatusPill status="SUBMITTED" /></div></div><Button onClick={() => onNavigate("home")}>Return to overview</Button></Card></div>;

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}><I.ArrowLeft /> Back to overview</button>
    <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>{persona === "retail" ? "Transfer money" : "Business payment"}</h1>
    <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 28px" }}>{persona === "retail" ? "Send money to another account." : "Initiate a business payment."}</p>
    <Card style={{ maxWidth: 600 }}>
      <Select label="From account" value={form.sourceAccount} onChange={set("sourceAccount")} options={data.accounts.map(a => ({ value: a.id, label: `${a.name} — ${a.balance} €` }))} required />
      <Input label="Beneficiary name" value={form.beneficiaryName} onChange={set("beneficiaryName")} placeholder="e.g. Maria Laaksonen" required error={errors.beneficiaryName} />
      <Input label="Beneficiary IBAN" value={form.beneficiary} onChange={set("beneficiary")} placeholder="FI00 0000 0000 0000 00" required error={errors.beneficiary} />
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
        <Input label="Amount" value={form.amount} onChange={set("amount")} type="number" prefix="€" required error={errors.amount} />
        <Select label="Currency" value={form.currency} onChange={set("currency")} options={[{ value: "EUR", label: "EUR" }, { value: "SEK", label: "SEK" }, { value: "USD", label: "USD" }]} />
      </div>
      {Number(form.amount) > (persona === "retail" ? 5000 : 50000) && <Banner type="warning"><I.AlertTriangle /> Large transfer — additional confirmation required.</Banner>}
      <Input label="Reference" value={form.reference} onChange={set("reference")} placeholder={persona === "retail" ? "e.g. Rent April" : "e.g. Invoice #INV-2026-0412"} />
      <Input label="Execution date" value={form.executionDate} onChange={set("executionDate")} type="date" />
      {persona === "business" && <><div style={{ borderTop: `1px solid ${TOKENS.borderLight}`, margin: "8px 0 20px", paddingTop: 20 }}><p style={{ fontSize: 12, fontWeight: 600, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.8, margin: "0 0 16px" }}>Business controls</p></div><Input label="Approver" value={form.approver} onChange={set("approver")} placeholder="e.g. CFO" /><Input label="Internal reference" value={form.internalRef} onChange={set("internalRef")} /></>}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 8 }}><Button variant="secondary" onClick={() => onNavigate("home")}>Cancel</Button><Button onClick={() => { if (validate()) setShowConfirm(true); }}>Review transfer</Button></div>
    </Card>
    <Modal open={showConfirm} onClose={() => setShowConfirm(false)} title="Confirm transfer">
      <div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 20, marginBottom: 20 }}>
        {[["From", data.accounts.find(a => a.id === form.sourceAccount)?.name], ["To", `${form.beneficiaryName} (${form.beneficiary})`], ["Amount", `${Number(form.amount).toLocaleString("fi-FI")} ${form.currency}`], ["Reference", form.reference || "—"], ["Date", form.executionDate]].map(([k, v], i, a) => <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < a.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}><span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{k}</span><span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, textAlign: "right", maxWidth: "60%" }}>{v}</span></div>)}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}><Button variant="secondary" onClick={() => setShowConfirm(false)}>Cancel</Button><Button variant="navy" disabled={submitting} onClick={async () => { setSubmitting(true); try { const r = await CamundaBFF.startProcess("money-transfer", { persona, customerId: data.customerId, formData: form }); setResult(r); setShowConfirm(false); } catch { setResult({ error: true }); setShowConfirm(false); } setSubmitting(false); }}>{submitting ? <><Spinner size={16} /> Processing...</> : "Confirm & send"}</Button></div>
    </Modal>
  </div>;
}

function CustomerLoan({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(persona === "retail" ? { amount: "15000", term: "36", purpose: "home-improvement", employment: "employed", monthlyIncome: "4200" } : { amount: "150000", turnover: "2400000", purpose: "expansion", entityType: "limited-company", contactPerson: data.contactPerson });
  const [documents, setDocuments] = useState({ proofOfAddress: null, proofOfIncome: null, proofOfIdentity: null, proofOfCompanyRegistration: null, proofOfVatNumber: null });
  const [uploadedDocuments, setUploadedDocuments] = useState({});
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [submitError, setSubmitError] = useState("");
  const set = k => v => setForm(p => ({ ...p, [k]: v }));

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(persona === "retail" ? { amount: "15000", term: "36", purpose: "home-improvement", employment: "employed", monthlyIncome: "4200" } : { amount: "150000", turnover: "2400000", purpose: "expansion", entityType: "limited-company", contactPerson: data.contactPerson });
    setDocuments({ proofOfAddress: null, proofOfIncome: null, proofOfIdentity: null, proofOfCompanyRegistration: null, proofOfVatNumber: null });
    setUploadedDocuments({});
    setUploadingDocuments(false);
    setStep(1);
    setResult(null);
    setSubmitError("");
  }, [persona, data.contactPerson]);

  const setDocument = key => (event) => {
    const file = event.target.files?.[0] || null;
    setDocuments(prev => ({ ...prev, [key]: file }));
    setUploadedDocuments({});
    setSubmitError("");
  };

  const requiredDocuments = persona === "retail"
    ? [{ key: "proofOfAddress", label: "Proof of address" }, { key: "proofOfIncome", label: "Proof of income" }, { key: "proofOfIdentity", label: "Proof of identity" }]
    : [{ key: "proofOfAddress", label: "Proof of address" }, { key: "proofOfIncome", label: "Proof of income" }, { key: "proofOfIdentity", label: "Proof of identity" }, { key: "proofOfCompanyRegistration", label: "Proof of company registration" }, { key: "proofOfVatNumber", label: "Proof of VAT number" }];

  const allRequiredDocsUploaded = requiredDocuments.every(({ key }) => Boolean(documents[key]));

  const uploadDocumentsBeforeReview = async () => {
    const filesToUpload = requiredDocuments.map(({ key }) => documents[key]).filter(Boolean);
    if (filesToUpload.length !== requiredDocuments.length) {
      setSubmitError("Please upload all required documents first.");
      return;
    }

    setUploadingDocuments(true);
    setSubmitError("");
    try {
      const uploadRes = await CamundaBFF.uploadDocuments(filesToUpload);
      const mapped = Object.fromEntries(requiredDocuments.map(({ key }, i) => {
        const uploadedDoc = uploadRes.documents?.[i];
        if (!uploadedDoc?.documentId) throw new Error("Document upload did not return documentId");
        return [key, uploadedDoc];
      }));
      setUploadedDocuments(mapped);
      setStep(4);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Document upload failed.");
    } finally {
      setUploadingDocuments(false);
    }
  };

  if (result && !result.error) return <div style={{ animation: "fadeIn 0.3s ease" }}><button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}><I.ArrowLeft /> Back</button><Card style={{ maxWidth: 560, textAlign: "center", padding: "48px 40px" }}><div style={{ width: 56, height: 56, borderRadius: "50%", background: TOKENS.successBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px", color: TOKENS.success }}><I.Check /></div><h2 style={{ fontSize: 22, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Application received</h2><p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px" }}>We'll review and get back to you within 1–3 business days.</p><div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 16, marginBottom: 24 }}><div style={{ display: "flex", justifyContent: "space-between", mb: 8 }}><span style={{ fontSize: 13, color: TOKENS.textSecondary }}>Reference</span><span style={{ fontSize: 13, fontWeight: 600, fontFamily: TOKENS.fontMono }}>{result.referenceNumber}</span></div></div><Button onClick={() => onNavigate("home")}>Return to overview</Button></Card></div>;

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <button onClick={() => step > 1 ? setStep(step - 1) : onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}><I.ArrowLeft /> {step > 1 ? "Previous step" : "Back"}</button>
    <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>{persona === "retail" ? "Personal loan" : "Business financing"}</h1>
    <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px" }}>Step {step} of 4</p>
    <div style={{ display: "flex", gap: 4, marginBottom: 32 }}>{[1, 2, 3, 4].map(i => <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i <= step ? TOKENS.orange : TOKENS.border, transition: "background 0.3s" }} />)}</div>
    {submitError && <Banner type="error" onClose={() => setSubmitError("")}>{submitError}</Banner>}
    <Card style={{ maxWidth: 600 }}>
      {step === 1 && <><Input label={persona === "retail" ? "Loan amount (€)" : "Financing amount (€)"} value={form.amount} onChange={set("amount")} type="number" prefix="€" required />{persona === "retail" && <Select label="Term" value={form.term} onChange={set("term")} options={[{ value: "12", label: "12 months" }, { value: "24", label: "24 months" }, { value: "36", label: "36 months" }, { value: "60", label: "60 months" }]} required />}<Select label="Purpose" value={form.purpose} onChange={set("purpose")} options={persona === "retail" ? [{ value: "home-improvement", label: "Home improvement" }, { value: "vehicle", label: "Vehicle" }, { value: "education", label: "Education" }, { value: "other", label: "Other" }] : [{ value: "expansion", label: "Business expansion" }, { value: "equipment", label: "Equipment" }, { value: "working-capital", label: "Working capital" }, { value: "other", label: "Other" }]} required /><div style={{ display: "flex", justifyContent: "flex-end" }}><Button onClick={() => setStep(2)}>Continue</Button></div></>}
      {step === 2 && <>{persona === "retail" ? <><Select label="Employment" value={form.employment} onChange={set("employment")} options={[{ value: "employed", label: "Employed" }, { value: "self-employed", label: "Self-employed" }, { value: "retired", label: "Retired" }]} required /><Input label="Monthly income (€)" value={form.monthlyIncome} onChange={set("monthlyIncome")} type="number" prefix="€" required /></> : <><Input label="Annual turnover (€)" value={form.turnover} onChange={set("turnover")} type="number" prefix="€" required /><Select label="Entity type" value={form.entityType} onChange={set("entityType")} options={[{ value: "limited-company", label: "Osakeyhtiö (Oy)" }, { value: "partnership", label: "Kommandiittiyhtiö (Ky)" }, { value: "sole-proprietor", label: "Toiminimi" }]} required /><Input label="Contact person" value={form.contactPerson} onChange={set("contactPerson")} required /></>}<div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}><Button variant="secondary" onClick={() => setStep(1)}>Back</Button><Button onClick={() => setStep(3)}>Upload documents</Button></div></>}
      {step === 3 && <><h3 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Upload documents</h3><p style={{ color: TOKENS.textSecondary, fontSize: 13, margin: "0 0 20px" }}>Upload all required files before review.</p><div style={{ display: "grid", gap: 14 }}>{requiredDocuments.map(({ key, label }) => <div key={key}><label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 6 }}>{label} <span style={{ color: TOKENS.orange }}>*</span></label><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={setDocument(key)} style={{ width: "100%", padding: "10px 12px", border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusSm, fontFamily: TOKENS.font, fontSize: 13, boxSizing: "border-box" }} /><p style={{ margin: "6px 0 0", fontSize: 12, color: documents[key] ? TOKENS.success : TOKENS.textMuted }}>{documents[key] ? `Selected: ${documents[key].name}` : "No file selected"}</p></div>)}</div>{!allRequiredDocsUploaded && <Banner type="warning">Please upload all required documents to continue.</Banner>}<div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}><Button variant="secondary" onClick={() => setStep(2)}>Back</Button><Button onClick={uploadDocumentsBeforeReview} disabled={!allRequiredDocsUploaded || uploadingDocuments}>{uploadingDocuments ? <><Spinner size={16} /> Uploading...</> : "Review"}</Button></div></>}
      {step === 4 && <><h3 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 20px" }}>Review application</h3><div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 20, marginBottom: 20 }}>{Object.entries(form).map(([k, v], i, a) => <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < a.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}><span style={{ fontSize: 13, color: TOKENS.textSecondary, textTransform: "capitalize" }}>{k.replace(/([A-Z])/g, " $1")}</span><span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark }}>{v}</span></div>)}</div><div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 20, marginBottom: 20 }}>{requiredDocuments.map(({ key, label }, i) => <div key={key} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < requiredDocuments.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}><span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{label}</span><span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark }}>{documents[key]?.name || "Missing"}</span></div>)}</div><Banner type="info">This is a preliminary application — no credit decision is made at this stage.</Banner><div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}><Button variant="secondary" onClick={() => setStep(3)}>Edit documents</Button><Button disabled={submitting} onClick={async () => {
        setSubmitting(true);
        setSubmitError("");
        try {
          if (Object.keys(uploadedDocuments).length !== requiredDocuments.length) {
            throw new Error("Upload documents before submitting the application.");
          }
          setResult(await CamundaBFF.startProcess("loan-application", { persona, customerId: data.customerId, formData: { ...form, uploadedDocuments } }));
        } catch (err) {
          console.error("Loan submit failed:", err);
          setSubmitError(err instanceof Error ? err.message : "Submitting application failed.");
          setResult({ error: true });
        }
        setSubmitting(false);
      }}>{submitting ? <><Spinner size={16} /> Submitting...</> : "Submit application"}</Button></div></>}
    </Card>
  </div>;
}

function CustomerDetails({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const [form, setForm] = useState(persona === "retail" ? { name: data.name, email: data.email, phone: data.phone, address: data.address, language: data.language } : { companyName: data.name, contactPerson: data.contactPerson, email: data.email, phone: data.phone, address: data.address, vatId: data.vatId, businessId: data.businessId, language: data.language });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const set = k => v => setForm(p => ({ ...p, [k]: v }));

  if (result && !result.error) return <div style={{ animation: "fadeIn 0.3s ease" }}><button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}><I.ArrowLeft /> Back</button><Card style={{ maxWidth: 560, textAlign: "center", padding: "48px 40px" }}><div style={{ width: 56, height: 56, borderRadius: "50%", background: TOKENS.successBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px", color: TOKENS.success }}><I.Check /></div><h2 style={{ fontSize: 22, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Details update submitted</h2><p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px" }}>You'll be notified once confirmed.</p><div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 16, marginBottom: 24 }}><div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ fontSize: 13, color: TOKENS.textSecondary }}>Reference</span><span style={{ fontSize: 13, fontWeight: 600, fontFamily: TOKENS.fontMono }}>{result.referenceNumber}</span></div></div><Button onClick={() => onNavigate("home")}>Return to overview</Button></Card></div>;

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}><I.ArrowLeft /> Back</button>
    <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 28px" }}>{persona === "retail" ? "Update your details" : "Update company details"}</h1>
    <Card style={{ maxWidth: 600 }}>
      {Object.entries(form).map(([k, v]) => <Input key={k} label={k.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase())} value={v} onChange={set(k)} />)}
      <div style={{ display: "flex", gap: 12, marginTop: 8 }}><Button disabled={submitting} onClick={async () => { setSubmitting(true); try { setResult(await CamundaBFF.startProcess("customer-details-update", { persona, customerId: data.customerId, formData: form })); } catch { setResult({ error: true }); } setSubmitting(false); }}>{submitting ? <><Spinner size={16} /> Submitting...</> : "Submit changes"}</Button><Button variant="secondary" onClick={() => onNavigate("home")}>Cancel</Button></div>
    </Card>
  </div>;
}

function CustomerRequests({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const requests = useRequests(data.customerId);
  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}><I.ArrowLeft /> Back</button>
    <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 28px" }}>Your requests</h1>
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: "140px 1fr 120px 120px 140px", padding: "14px 24px", background: TOKENS.bg, borderBottom: `1px solid ${TOKENS.border}`, fontSize: 12, fontWeight: 700, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.6 }}><span>Reference</span><span>Type</span><span>Amount</span><span>Date</span><span>Status</span></div>
      {requests.map((req, i) => <div key={req.id} style={{ display: "grid", gridTemplateColumns: "140px 1fr 120px 120px 140px", padding: "16px 24px", borderBottom: i < requests.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none", alignItems: "center" }}><span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, fontFamily: TOKENS.fontMono }}>{req.id}</span><span style={{ fontSize: 14, color: TOKENS.text }}>{req.type}</span><span style={{ fontSize: 13, fontFamily: TOKENS.fontMono }}>{req.amount || "—"}</span><span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{req.date}</span><StatusPill status={req.status} /></div>)}
    </Card>
  </div>;
}

// ─── Customer Portal Shell ───
// ─── New Customer Landing Page ───
function FileUploadField({ label, accept, required, file, onChange, hint }) {
  const uid = useId();
  const inputId = `fuf-${uid}`;
  return (
    <div style={{ marginBottom: 4 }}>
      {label && (
        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 6, letterSpacing: 0.2 }}>
          {label} {required && <span style={{ color: TOKENS.orange }}>*</span>}
        </label>
      )}
      <label htmlFor={inputId} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, padding: "16px 14px", border: `2px dashed ${file ? TOKENS.success : TOKENS.border}`, borderRadius: TOKENS.radiusSm, background: file ? TOKENS.successBg : TOKENS.bg, cursor: "pointer", transition: "all 0.2s", textAlign: "center" }}>
        {file ? (
          <div style={{ color: TOKENS.success }}>
            <I.Check s={20} />
            <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{file.name}</div>
            <div style={{ fontSize: 11, color: TOKENS.textSecondary, marginTop: 2 }}>{(file.size / 1024).toFixed(1)} KB — click to replace</div>
          </div>
        ) : (
          <div style={{ color: TOKENS.textSecondary }}>
            <I.FileText s={20} />
            <div style={{ fontSize: 13, marginTop: 4 }}>Click to upload or drag and drop</div>
            {hint && <div style={{ fontSize: 11, color: TOKENS.textMuted, marginTop: 2 }}>{hint}</div>}
          </div>
        )}
      </label>
      <input id={inputId} type="file" accept={accept} style={{ display: "none" }} onChange={(e) => onChange(e.target.files?.[0] || null)} />
    </div>
  );
}

function BusinessKYCPage({ branding, registrationData, onBack }) {
  const accent = branding?.accentColor || TOKENS.orange;

  const INDUSTRIES = [
    { value: "", label: "Select industry" },
    { value: "technology", label: "Technology & Software" },
    { value: "manufacturing", label: "Manufacturing" },
    { value: "retail", label: "Retail & Wholesale" },
    { value: "construction", label: "Construction & Real Estate" },
    { value: "healthcare", label: "Healthcare & Life Sciences" },
    { value: "finance", label: "Financial Services" },
    { value: "logistics", label: "Logistics & Transportation" },
    { value: "hospitality", label: "Hospitality & Tourism" },
    { value: "consulting", label: "Consulting & Professional Services" },
    { value: "energy", label: "Energy & Utilities" },
    { value: "agriculture", label: "Agriculture & Forestry" },
    { value: "other", label: "Other" },
  ];

  const [form, setForm] = useState({
    companyName: registrationData?.companyName || "",
    companyRegNumber: registrationData?.vatNumber || "",
    industry: "",
    countryOfIncorporation: registrationData?.countryOfIncorporation || "",
    annualTurnover: registrationData?.annualTurnover ? String(registrationData.annualTurnover) : "",
    currency: registrationData?.currency || "EUR",
    contactName: registrationData?.contactName || "",
    email: registrationData?.email || "",
    phone: registrationData?.phone || "",
  });
  const [proofOfFunds, setProofOfFunds] = useState(null);
  const [additionalCompanyDocuments, setAdditionalCompanyDocuments] = useState([
    { id: 1, label: "", file: null },
  ]);
  const [officers, setOfficers] = useState([
    { id: 1, name: "", role: "", proofOfAddress: null, proofOfIdentity: null },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [submitError, setSubmitError] = useState("");

  const setField = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));

  const addOfficer = () =>
    setOfficers((prev) => [...prev, { id: Date.now(), name: "", role: "", proofOfAddress: null, proofOfIdentity: null }]);

  const addCompanyDocument = () =>
    setAdditionalCompanyDocuments((prev) => [...prev, { id: Date.now(), label: "", file: null }]);

  const removeOfficer = (id) => setOfficers((prev) => prev.filter((o) => o.id !== id));

  const removeCompanyDocument = (id) => setAdditionalCompanyDocuments((prev) => prev.filter((doc) => doc.id !== id));

  const updateOfficer = (id, key, value) =>
    setOfficers((prev) => prev.map((o) => (o.id === id ? { ...o, [key]: value } : o)));

  const updateCompanyDocument = (id, key, value) =>
    setAdditionalCompanyDocuments((prev) => prev.map((doc) => (doc.id === id ? { ...doc, [key]: value } : doc)));

  const companyDocumentsToUpload = additionalCompanyDocuments.filter((doc) => doc.file);

  const uploadDocumentsBeforeSubmission = async () => {
    // Validate all required documents are present
    if (officers.some((o) => !o.proofOfAddress || !o.proofOfIdentity)) {
      setSubmitError("All officers must have proof of address and identity.");
      return;
    }

    setUploadingDocuments(true);
    setSubmitError("");
    try {
      const uploadEntries = [
        proofOfFunds ? {
          file: proofOfFunds,
          slot: "kyc-proof-of-funds",
          category: "source-of-funds",
          label: "Proof of funds",
        } : null,
        ...companyDocumentsToUpload.map((document) => ({
          file: document.file,
          slot: `company-document-${document.id}`,
          category: "company-document",
          label: document.label || document.file.name,
        })),
        ...officers.flatMap((officer) => ([
          {
            file: officer.proofOfAddress,
            slot: `officer-${officer.id}-proof-of-address`,
            category: "officer-document",
            officerId: String(officer.id),
            label: `${officer.name || "Officer"} proof of address`,
          },
          {
            file: officer.proofOfIdentity,
            slot: `officer-${officer.id}-proof-of-identity`,
            category: "officer-document",
            officerId: String(officer.id),
            label: `${officer.name || "Officer"} proof of identity`,
          },
        ])),
      ].filter(Boolean);

      const uploadResult = await CamundaBFF.uploadDocuments(uploadEntries);
      return uploadResult;
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Document upload failed.");
      return null;
    } finally {
      setUploadingDocuments(false);
    }
  };

  const isValid =
    form.companyName && form.companyRegNumber && form.industry &&
    form.countryOfIncorporation && form.annualTurnover && form.currency &&
    form.contactName && form.email && form.phone &&
    officers.length > 0 &&
    officers.every((o) => o.name && o.proofOfAddress && o.proofOfIdentity);

  if (submissionResult) {
    return (
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "42px 24px 72px", fontFamily: TOKENS.font }}>
        <Card style={{ maxWidth: 640, margin: "0 auto", padding: "46px 40px", textAlign: "center" }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: TOKENS.successBg, color: TOKENS.success, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px" }}>
            <I.Check s={22} />
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.4 }}>KYC Submitted</h2>
          <p style={{ fontSize: 14, color: TOKENS.textSecondary, margin: "0 0 16px", lineHeight: 1.6 }}>
            Your KYC documents and company details have been received. Our compliance team will review the submission and contact you within 2 business days.
          </p>
          <div style={{ background: TOKENS.bg, border: `1px solid ${TOKENS.borderLight}`, borderRadius: TOKENS.radiusSm, padding: "14px 16px", textAlign: "left" }}>
            <p style={{ fontSize: 12, color: TOKENS.textSecondary, margin: "0 0 6px", textTransform: "uppercase", letterSpacing: 0.6 }}>Summary</p>
            <p style={{ fontSize: 13, color: TOKENS.text, margin: "0 0 4px" }}>{form.companyName} — {officers.length} officer{officers.length !== 1 ? "s" : ""}</p>
            <p style={{ fontSize: 12, color: TOKENS.textSecondary, margin: 0 }}>Registration: {form.companyRegNumber}</p>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
              <span style={{ fontSize: 12, color: TOKENS.textSecondary }}>Reference</span>
              <span style={{ fontSize: 12, color: TOKENS.dark, fontWeight: 700, fontFamily: TOKENS.fontMono }}>{submissionResult.referenceNumber}</span>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 980, margin: "0 auto", padding: "36px 24px 72px", fontFamily: TOKENS.font }}>
      <button onClick={onBack} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 20, fontSize: 14, fontWeight: 600, fontFamily: TOKENS.font }}>
        <I.ArrowLeft /> Back to registration
      </button>
      <h1 style={{ fontSize: 30, fontWeight: 800, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.6 }}>Company Information</h1>
      <p style={{ fontSize: 15, color: TOKENS.textSecondary, margin: "0 0 26px" }}>Provide company details, officer information and supporting documents for compliance review.</p>

      {/* Company Details */}
      <Card style={{ marginBottom: 18 }}>
        <div style={{ padding: "24px 26px" }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: TOKENS.dark, margin: "0 0 14px" }}>Company Details</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <Input label="Company Name" value={form.companyName} onChange={setField("companyName")} required />
            <Input label="Company Registration Number" value={form.companyRegNumber} onChange={setField("companyRegNumber")} placeholder="e.g. 1234567-8" required />
            <div style={{ gridColumn: "1 / -1" }}>
              <Select label="Industry" value={form.industry} onChange={setField("industry")} options={INDUSTRIES} required />
            </div>
            <Input label="Country of incorporation" value={form.countryOfIncorporation} onChange={setField("countryOfIncorporation")} required />
            <Input label="Annual turnover" value={form.annualTurnover} onChange={setField("annualTurnover")} type="number" required />
            <Select label="Currency" value={form.currency} onChange={setField("currency")} options={[{ value: "EUR", label: "EUR" }, { value: "GBP", label: "GBP" }, { value: "USD", label: "USD" }]} required />
            <Input label="Contact person" value={form.contactName} onChange={setField("contactName")} required />
            <Input label="Email" type="email" value={form.email} onChange={setField("email")} required />
            <Input label="Phone" value={form.phone} onChange={setField("phone")} placeholder="+358 ..." required />
          </div>
        </div>
      </Card>

      {/* Proof of Funds */}
      <Card style={{ marginBottom: 18 }}>
        <div style={{ padding: "24px 26px" }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: TOKENS.dark, margin: "0 0 6px" }}>Source of Funds Document</h2>
          <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: "0 0 16px" }}>
            Upload proof of funds documentation for compliance review.
          </p>
          <FileUploadField
            label="Proof of funds document"
            file={proofOfFunds}
            onChange={setProofOfFunds}
            accept=".pdf,.jpg,.jpeg,.png"
            hint="PDF, JPG or PNG — max 10 MB (optional)"
          />
        </div>
      </Card>

      <Card style={{ marginBottom: 18 }}>
        <div style={{ padding: "24px 26px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: TOKENS.dark, margin: 0 }}>Additional Company Documents</h2>
            <button
              onClick={addCompanyDocument}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", background: TOKENS.bg, color: TOKENS.dark, border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusSm, fontSize: 13, fontWeight: 600, fontFamily: TOKENS.font, cursor: "pointer" }}
            >
              + Add file
            </button>
          </div>
          <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: "0 0 18px" }}>
            Add any number of supporting files, such as audited accounts, incorporation certificates, or board resolutions.
          </p>

          {additionalCompanyDocuments.map((document, idx) => (
            <div key={document.id} style={{ border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusSm, padding: "18px 20px 12px", marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: TOKENS.text }}>Supporting file {idx + 1}</span>
                {additionalCompanyDocuments.length > 1 && (
                  <button onClick={() => removeCompanyDocument(document.id)} style={{ background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 4, display: "flex", alignItems: "center" }}>
                    <I.X />
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <Input label="Document label" value={document.label} onChange={(value) => updateCompanyDocument(document.id, "label", value)} placeholder="e.g. Audited accounts 2025" />
                <FileUploadField
                  label="Document file"
                  file={document.file}
                  onChange={(file) => updateCompanyDocument(document.id, "file", file)}
                  accept=".pdf,.jpg,.jpeg,.png"
                  hint="Optional additional supporting document"
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Officers */}
      <Card style={{ marginBottom: 22 }}>
        <div style={{ padding: "24px 26px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: TOKENS.dark, margin: 0 }}>Company Officers</h2>
            <button
              onClick={addOfficer}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", background: accent, color: TOKENS.white, border: "none", borderRadius: TOKENS.radiusSm, fontSize: 13, fontWeight: 600, fontFamily: TOKENS.font, cursor: "pointer" }}
            >
              + Add officer
            </button>
          </div>
          <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: "0 0 18px" }}>
            Provide details and identity documents for all directors, beneficial owners, and authorised signatories.
          </p>

          {officers.map((officer, idx) => (
            <div key={officer.id} style={{ border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusSm, padding: "20px 20px 12px", marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: TOKENS.text }}>Officer {idx + 1}</span>
                {officers.length > 1 && (
                  <button onClick={() => removeOfficer(officer.id)} style={{ background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 4, display: "flex", alignItems: "center" }}>
                    <I.X />
                  </button>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 8 }}>
                <Input label="Full name" value={officer.name} onChange={(v) => updateOfficer(officer.id, "name", v)} required />
                <Input label="Role / Title" value={officer.role} onChange={(v) => updateOfficer(officer.id, "role", v)} placeholder="e.g. Director, CEO" />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <FileUploadField
                  label="Proof of address"
                  required
                  file={officer.proofOfAddress}
                  onChange={(f) => updateOfficer(officer.id, "proofOfAddress", f)}
                  accept=".pdf,.jpg,.jpeg,.png"
                  hint="Utility bill or bank statement, max 10 MB"
                />
                <FileUploadField
                  label="Proof of identity"
                  required
                  file={officer.proofOfIdentity}
                  onChange={(f) => updateOfficer(officer.id, "proofOfIdentity", f)}
                  accept=".pdf,.jpg,.jpeg,.png"
                  hint="Passport or national ID card"
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {submitError && <Banner type="error" onClose={() => setSubmitError("")}>{submitError}</Banner>}

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          onClick={async () => {
            // One-click flow: upload documents first, then start process.
            const uploadResult = await uploadDocumentsBeforeSubmission();
            if (!uploadResult) {
              return;
            }

            setSubmitting(true);
            setSubmitError("");
            try {
              const uploadedDocsList = uploadResult.documents || [];
              const uploadedBySlot = new Map(uploadedDocsList.map((document) => [document.uploadSlot, document]));

              const proofOfFundsDocument = uploadedBySlot.get("kyc-proof-of-funds") || null;
              const additionalUploadedCompanyDocuments = companyDocumentsToUpload
                .map((document) => uploadedBySlot.get(`company-document-${document.id}`))
                .filter(Boolean);

              const officersWithDocuments = officers.map((officer) => ({
                name: officer.name,
                role: officer.role || "",
                proofOfAddress: uploadedBySlot.get(`officer-${officer.id}-proof-of-address`) || null,
                proofOfIdentity: uploadedBySlot.get(`officer-${officer.id}-proof-of-identity`) || null,
              }));

              const financialProducts = registrationData?.financialProducts || [];
              const assetManagementProducts = registrationData?.assetManagementProducts || [];
              const result = await CamundaBFF.startProcess("b2b-customer-onboarding", {
                persona: "business",
                customerId: form.companyRegNumber,
                formData: {
                  companyName: form.companyName,
                  companyRegNumber: form.companyRegNumber,
                  industry: form.industry,
                  countryOfIncorporation: form.countryOfIncorporation,
                  annualTurnover: Number(form.annualTurnover),
                  currency: form.currency,
                  contactPerson: {
                    name: form.contactName,
                    email: form.email,
                    phone: form.phone,
                  },
                  selectedProducts: {
                    financialProducts,
                    assetManagementProducts,
                  },
                  sourceOfFunds: {
                    description: "Submitted by customer during business onboarding KYC",
                    documents: proofOfFundsDocument ? [proofOfFundsDocument] : [],
                  },
                  additionalCompanyDocuments: additionalUploadedCompanyDocuments,
                  companyOfficers: officersWithDocuments,
                  uploadedDocuments: {
                    proofOfFunds: proofOfFundsDocument,
                    companyDocuments: additionalUploadedCompanyDocuments,
                    officers: officersWithDocuments,
                  },
                },
              });
              setSubmissionResult(result);
            } catch (err) {
              setSubmitError(err instanceof Error ? err.message : "Submission failed");
            } finally {
              setSubmitting(false);
            }
          }}
          disabled={!isValid || uploadingDocuments || submitting}
          style={{
            padding: "12px 28px",
            background: accent,
            color: TOKENS.white,
            border: "none",
            borderRadius: TOKENS.radius,
            fontSize: 14,
            fontWeight: 700,
            fontFamily: TOKENS.font,
            cursor: (!isValid || uploadingDocuments || submitting) ? "not-allowed" : "pointer",
            opacity: (!isValid || uploadingDocuments || submitting) ? 0.6 : 1,
          }}
        >
          {uploadingDocuments ? (
            <>Uploading documents...</>
          ) : submitting ? (
            <>Submitting...</>
          ) : (
            "Submit application"
          )}
        </button>
      </div>
    </div>
  );
}

function BusinessAccountRegistrationPage({ branding, onBack, onProceedToKYC }) {
  const accent = branding?.accentColor || TOKENS.orange;
  const COUNTRIES = [
    { value: "", label: "Select country" },
    { value: "AF", label: "Afghanistan" },
    { value: "AL", label: "Albania" },
    { value: "DZ", label: "Algeria" },
    { value: "AD", label: "Andorra" },
    { value: "AO", label: "Angola" },
    { value: "AR", label: "Argentina" },
    { value: "AM", label: "Armenia" },
    { value: "AU", label: "Australia" },
    { value: "AT", label: "Austria" },
    { value: "AZ", label: "Azerbaijan" },
    { value: "BH", label: "Bahrain" },
    { value: "BD", label: "Bangladesh" },
    { value: "BY", label: "Belarus" },
    { value: "BE", label: "Belgium" },
    { value: "BZ", label: "Belize" },
    { value: "BJ", label: "Benin" },
    { value: "BT", label: "Bhutan" },
    { value: "BO", label: "Bolivia" },
    { value: "BA", label: "Bosnia and Herzegovina" },
    { value: "BW", label: "Botswana" },
    { value: "BR", label: "Brazil" },
    { value: "BN", label: "Brunei" },
    { value: "BG", label: "Bulgaria" },
    { value: "BF", label: "Burkina Faso" },
    { value: "BI", label: "Burundi" },
    { value: "CV", label: "Cabo Verde" },
    { value: "KH", label: "Cambodia" },
    { value: "CM", label: "Cameroon" },
    { value: "CA", label: "Canada" },
    { value: "CF", label: "Central African Republic" },
    { value: "TD", label: "Chad" },
    { value: "CL", label: "Chile" },
    { value: "CN", label: "China" },
    { value: "CO", label: "Colombia" },
    { value: "KM", label: "Comoros" },
    { value: "CG", label: "Congo" },
    { value: "CR", label: "Costa Rica" },
    { value: "HR", label: "Croatia" },
    { value: "CU", label: "Cuba" },
    { value: "CY", label: "Cyprus" },
    { value: "CZ", label: "Czech Republic" },
    { value: "DK", label: "Denmark" },
    { value: "DJ", label: "Djibouti" },
    { value: "DO", label: "Dominican Republic" },
    { value: "EC", label: "Ecuador" },
    { value: "EG", label: "Egypt" },
    { value: "SV", label: "El Salvador" },
    { value: "GQ", label: "Equatorial Guinea" },
    { value: "ER", label: "Eritrea" },
    { value: "EE", label: "Estonia" },
    { value: "SZ", label: "Eswatini" },
    { value: "ET", label: "Ethiopia" },
    { value: "FJ", label: "Fiji" },
    { value: "FI", label: "Finland" },
    { value: "FR", label: "France" },
    { value: "GA", label: "Gabon" },
    { value: "GM", label: "Gambia" },
    { value: "GE", label: "Georgia" },
    { value: "DE", label: "Germany" },
    { value: "GH", label: "Ghana" },
    { value: "GR", label: "Greece" },
    { value: "GT", label: "Guatemala" },
    { value: "GN", label: "Guinea" },
    { value: "GW", label: "Guinea-Bissau" },
    { value: "GY", label: "Guyana" },
    { value: "HT", label: "Haiti" },
    { value: "HN", label: "Honduras" },
    { value: "HU", label: "Hungary" },
    { value: "IS", label: "Iceland" },
    { value: "IN", label: "India" },
    { value: "ID", label: "Indonesia" },
    { value: "IR", label: "Iran" },
    { value: "IQ", label: "Iraq" },
    { value: "IE", label: "Ireland" },
    { value: "IL", label: "Israel" },
    { value: "IT", label: "Italy" },
    { value: "JM", label: "Jamaica" },
    { value: "JP", label: "Japan" },
    { value: "JO", label: "Jordan" },
    { value: "KZ", label: "Kazakhstan" },
    { value: "KE", label: "Kenya" },
    { value: "KW", label: "Kuwait" },
    { value: "KG", label: "Kyrgyzstan" },
    { value: "LA", label: "Laos" },
    { value: "LV", label: "Latvia" },
    { value: "LB", label: "Lebanon" },
    { value: "LS", label: "Lesotho" },
    { value: "LR", label: "Liberia" },
    { value: "LY", label: "Libya" },
    { value: "LI", label: "Liechtenstein" },
    { value: "LT", label: "Lithuania" },
    { value: "LU", label: "Luxembourg" },
    { value: "MG", label: "Madagascar" },
    { value: "MW", label: "Malawi" },
    { value: "MY", label: "Malaysia" },
    { value: "MV", label: "Maldives" },
    { value: "ML", label: "Mali" },
    { value: "MT", label: "Malta" },
    { value: "MR", label: "Mauritania" },
    { value: "MU", label: "Mauritius" },
    { value: "MX", label: "Mexico" },
    { value: "MD", label: "Moldova" },
    { value: "MC", label: "Monaco" },
    { value: "MN", label: "Mongolia" },
    { value: "ME", label: "Montenegro" },
    { value: "MA", label: "Morocco" },
    { value: "MZ", label: "Mozambique" },
    { value: "MM", label: "Myanmar" },
    { value: "NA", label: "Namibia" },
    { value: "NP", label: "Nepal" },
    { value: "NL", label: "Netherlands" },
    { value: "NZ", label: "New Zealand" },
    { value: "NI", label: "Nicaragua" },
    { value: "NE", label: "Niger" },
    { value: "NG", label: "Nigeria" },
    { value: "MK", label: "North Macedonia" },
    { value: "NO", label: "Norway" },
    { value: "OM", label: "Oman" },
    { value: "PK", label: "Pakistan" },
    { value: "PA", label: "Panama" },
    { value: "PG", label: "Papua New Guinea" },
    { value: "PY", label: "Paraguay" },
    { value: "PE", label: "Peru" },
    { value: "PH", label: "Philippines" },
    { value: "PL", label: "Poland" },
    { value: "PT", label: "Portugal" },
    { value: "QA", label: "Qatar" },
    { value: "RO", label: "Romania" },
    { value: "RU", label: "Russia" },
    { value: "RW", label: "Rwanda" },
    { value: "SA", label: "Saudi Arabia" },
    { value: "SN", label: "Senegal" },
    { value: "RS", label: "Serbia" },
    { value: "SL", label: "Sierra Leone" },
    { value: "SG", label: "Singapore" },
    { value: "SK", label: "Slovakia" },
    { value: "SI", label: "Slovenia" },
    { value: "SO", label: "Somalia" },
    { value: "ZA", label: "South Africa" },
    { value: "SS", label: "South Sudan" },
    { value: "ES", label: "Spain" },
    { value: "LK", label: "Sri Lanka" },
    { value: "SD", label: "Sudan" },
    { value: "SR", label: "Suriname" },
    { value: "SE", label: "Sweden" },
    { value: "CH", label: "Switzerland" },
    { value: "SY", label: "Syria" },
    { value: "TW", label: "Taiwan" },
    { value: "TJ", label: "Tajikistan" },
    { value: "TZ", label: "Tanzania" },
    { value: "TH", label: "Thailand" },
    { value: "TG", label: "Togo" },
    { value: "TT", label: "Trinidad and Tobago" },
    { value: "TN", label: "Tunisia" },
    { value: "TR", label: "Turkey" },
    { value: "TM", label: "Turkmenistan" },
    { value: "UG", label: "Uganda" },
    { value: "UA", label: "Ukraine" },
    { value: "AE", label: "United Arab Emirates" },
    { value: "GB", label: "United Kingdom" },
    { value: "US", label: "United States" },
    { value: "UY", label: "Uruguay" },
    { value: "UZ", label: "Uzbekistan" },
    { value: "VE", label: "Venezuela" },
    { value: "VN", label: "Vietnam" },
    { value: "YE", label: "Yemen" },
    { value: "ZM", label: "Zambia" },
    { value: "ZW", label: "Zimbabwe" },
  ];

  const [form, setForm] = useState({
    companyName: "",
    vatNumber: "",
    countryOfIncorporation: "",
    annualTurnover: "",
    currency: "EUR",
    contactName: "",
    email: "",
    phone: "",
  });
  const [selectedFinancialProducts, setSelectedFinancialProducts] = useState([]);
  const [selectedAssetProducts, setSelectedAssetProducts] = useState([]);
  const [expandedProduct, setExpandedProduct] = useState(null);

  const financialProducts = [
    {
      id: "bca",
      name: "Business Current Account",
      desc: "A full-featured everyday business account with unlimited domestic transfers, multi-user access, and integrated accounting exports.",
      terms: [
        { label: "Monthly fee", value: "€0 (waived with min. €2,000 avg. balance)" },
        { label: "Domestic transfers", value: "Free, unlimited" },
        { label: "SEPA transfers", value: "€0.50 per transaction" },
        { label: "Overdraft facility", value: "Up to €25,000 subject to approval" },
        { label: "Overdraft rate", value: "7.5% p.a." },
        { label: "Account opening", value: "No charge" },
      ],
    },
    {
      id: "bcl",
      name: "Business Credit Line",
      desc: "A revolving credit facility that gives your business instant access to working capital whenever you need it, with interest charged only on amounts drawn.",
      terms: [
        { label: "Credit limit", value: "€10,000 – €500,000" },
        { label: "Interest rate (drawn)", value: "From 6.9% p.a. (variable, Euribor 3M + margin)" },
        { label: "Commitment fee (undrawn)", value: "0.5% p.a." },
        { label: "Arrangement fee", value: "1.0% of facility (min. €250)" },
        { label: "Repayment", value: "Revolving — redraw as you repay" },
        { label: "Review period", value: "Annual" },
      ],
    },
    {
      id: "inv",
      name: "Invoice Financing",
      desc: "Unlock cash tied up in unpaid invoices within 24 hours. We advance up to 90% of invoice value so you can keep trading without waiting for customers to pay.",
      terms: [
        { label: "Advance rate", value: "Up to 90% of invoice face value" },
        { label: "Discount rate", value: "From 1.2% per 30 days" },
        { label: "APR (representative)", value: "14.6% APR (variable)" },
        { label: "Minimum invoice", value: "€500" },
        { label: "Eligible debtors", value: "EU-registered businesses (B2B only)" },
        { label: "Service fee", value: "0.25% of turnover financed" },
      ],
    },
    {
      id: "eqf",
      name: "Equipment Financing",
      desc: "Finance the purchase of machinery, vehicles, or technology with fixed monthly repayments spread over the asset's useful life.",
      terms: [
        { label: "Loan amount", value: "€5,000 – €2,000,000" },
        { label: "Fixed interest rate", value: "From 4.95% p.a." },
        { label: "APR (representative)", value: "5.3% APR (fixed)" },
        { label: "Term", value: "12 – 84 months" },
        { label: "Deposit required", value: "From 10% of asset value" },
        { label: "Early repayment", value: "Permitted; 1% fee within first 12 months" },
      ],
    },
    {
      id: "ccc",
      name: "Corporate Credit Card",
      desc: "Visa Business cards for all employees with individual spend limits, real-time expense tracking, and up to 56 days interest-free on purchases.",
      terms: [
        { label: "Annual fee", value: "€60 per card (first card free)" },
        { label: "Interest-free period", value: "Up to 56 days" },
        { label: "Purchase rate", value: "22.9% APR (variable)" },
        { label: "Cash advance rate", value: "29.9% APR + €3 per withdrawal" },
        { label: "FX loading fee", value: "1.5% of transaction value" },
        { label: "Spend controls", value: "Per-card daily/monthly limits, MCC blocking" },
      ],
    },
  ];

  const assetManagementProducts = [
    {
      id: "tm",
      name: "Treasury Management",
      desc: "Centralise liquidity, automate cash sweeping, and optimise short-term investments across all your group entities through a single platform.",
      terms: [
        { label: "Platform fee", value: "€350/month (up to 5 entities)" },
        { label: "Notional pooling", value: "Available; zero-balance sweeping" },
        { label: "Overnight deposits", value: "ECB deposit rate – 0.10% p.a." },
        { label: "Time deposits (3M)", value: "From 3.20% p.a." },
        { label: "FX execution", value: "Spot & forward; bid-offer from 5 pips" },
        { label: "Reporting", value: "Real-time dashboard + daily cash position reports" },
      ],
    },
    {
      id: "cip",
      name: "Corporate Investment Portfolio",
      desc: "A discretionary or advisory investment mandate tailored to your company's risk appetite, investment horizon, and ESG preferences.",
      terms: [
        { label: "Minimum investment", value: "€500,000" },
        { label: "Management fee", value: "0.45% p.a. (discretionary)" },
        { label: "Advisory fee", value: "0.25% p.a. + transaction charges" },
        { label: "Expected return (moderate)", value: "4–6% p.a. (not guaranteed)" },
        { label: "Liquidity", value: "T+2 on most liquid instruments" },
        { label: "ESG screening", value: "Optional; Paris-aligned portfolios available" },
      ],
    },
    {
      id: "lm",
      name: "Liquidity Management",
      desc: "Automated intraday and overnight liquidity optimisation, ensuring your surplus cash always earns a return while maintaining full operational coverage.",
      terms: [
        { label: "Minimum balance", value: "€100,000 average monthly balance" },
        { label: "Overnight rate", value: "ECB rate – 0.05% (currently 3.95% p.a.)" },
        { label: "7-day notice account", value: "4.05% p.a. gross" },
        { label: "Setup fee", value: "None" },
        { label: "Same-day recall", value: "Available for overnight placements" },
        { label: "FSCS coverage", value: "€100,000 per entity (EU DGS equivalent)" },
      ],
    },
    {
      id: "pen",
      name: "Pension & Employee Investment Plans",
      desc: "Group occupational pension and employee share/savings schemes, helping you attract and retain talent with competitive benefits.",
      terms: [
        { label: "Employer contribution min.", value: "3% of gross salary (statutory)" },
        { label: "Employee contribution", value: "Voluntary, 1–20% of salary" },
        { label: "Plan management fee", value: "0.35% p.a. of assets under management" },
        { label: "Default fund", value: "Lifecycle (moderate risk); alternatives available" },
        { label: "Vesting schedule", value: "Immediate or cliff/graded (configurable)" },
        { label: "Tax relief", value: "Employer contributions fully deductible" },
      ],
    },
    {
      id: "fx",
      name: "FX & Hedging Services",
      desc: "Protect your business from adverse currency movements with spot, forward, and options contracts across 40+ currency pairs.",
      terms: [
        { label: "Supported pairs", value: "40+ pairs (EUR, USD, GBP, SEK, NOK, JPY, …)" },
        { label: "Spot rate spread", value: "From 0.3% above mid-market" },
        { label: "Forward contracts", value: "Up to 24 months; zero upfront premium" },
        { label: "FX options", value: "Available for hedges >€250,000 notional" },
        { label: "Settlement", value: "T+2 (spot); value date for forwards" },
        { label: "Minimum transaction", value: "€5,000 equivalent" },
      ],
    },
  ];

  const setField = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));

  const toggleSelection = (id, current, setter) => {
    setter(current.includes(id) ? current.filter((v) => v !== id) : [...current, id]);
  };

  const toggleExpand = (id) => setExpandedProduct((prev) => (prev === id ? null : id));

  const hasSelections = selectedFinancialProducts.length > 0 || selectedAssetProducts.length > 0;

  const renderProductCard = (product, selected, current, setter) => {
    const isSelected = selected.includes(product.id);
    const isExpanded = expandedProduct === product.id;
    return (
      <div
        key={product.id}
        style={{
          border: `1.5px solid ${isSelected ? accent : TOKENS.border}`,
          borderRadius: TOKENS.radiusSm,
          background: isSelected ? `${accent}08` : TOKENS.white,
          transition: "all 0.2s",
          overflow: "hidden",
        }}
      >
        {/* Header row — checkbox + name + chevron */}
        <div
          style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", cursor: "pointer" }}
          onClick={() => toggleExpand(product.id)}
        >
          <input
            type="checkbox"
            checked={isSelected}
            style={{ accentColor: accent, width: 15, height: 15, flexShrink: 0, cursor: "pointer" }}
            onChange={(e) => { e.stopPropagation(); toggleSelection(product.id, current, setter); }}
            onClick={(e) => e.stopPropagation()}
          />
          <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: TOKENS.dark }}>{product.name}</span>
          <svg
            width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={TOKENS.textSecondary}
            strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            style={{ transition: "transform 0.2s", transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)", flexShrink: 0 }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>

        {/* Expandable detail panel */}
        {isExpanded && (
          <div style={{ borderTop: `1px solid ${TOKENS.borderLight}`, padding: "14px 14px 16px", background: TOKENS.bg }}>
            <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: "0 0 14px", lineHeight: 1.6 }}>{product.desc}</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 20px" }}>
              {product.terms.map((t) => (
                <div key={t.label} style={{ display: "flex", flexDirection: "column", padding: "8px 10px", background: TOKENS.white, borderRadius: 6, border: `1px solid ${TOKENS.borderLight}` }}>
                  <span style={{ fontSize: 10, fontWeight: 600, color: TOKENS.textMuted, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 }}>{t.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark }}>{t.value}</span>
                </div>
              ))}
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); toggleSelection(product.id, current, setter); }}
              style={{
                marginTop: 14,
                padding: "8px 16px",
                background: isSelected ? TOKENS.errorBg : accent,
                color: isSelected ? TOKENS.error : TOKENS.white,
                border: isSelected ? `1px solid ${TOKENS.error}` : "none",
                borderRadius: TOKENS.radiusSm,
                fontSize: 13,
                fontWeight: 600,
                fontFamily: TOKENS.font,
                cursor: "pointer",
              }}
            >
              {isSelected ? "Remove from selection" : "Add to selection"}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 980, margin: "0 auto", padding: "36px 24px 72px", fontFamily: TOKENS.font }}>
      <button onClick={onBack} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 20, fontSize: 14, fontWeight: 600, fontFamily: TOKENS.font }}><I.ArrowLeft /> Back to New Customer</button>
      <h1 style={{ fontSize: 30, fontWeight: 800, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.6 }}>Register a Business Account</h1>
      <p style={{ fontSize: 15, color: TOKENS.textSecondary, margin: "0 0 26px" }}>Complete your company details and select the products you are interested in.</p>

      <Card style={{ marginBottom: 18 }}>
        <div style={{ padding: "24px 26px" }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>Company Information</h2>
          <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: "0 0 18px", fontWeight: 500 }}>Fill in company information</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <Input label="Company name" value={form.companyName} onChange={setField("companyName")} required />
            <Input label="VAT Number" value={form.vatNumber} onChange={setField("vatNumber")} placeholder="GB123456789" required />
            <div style={{ gridColumn: "1 / -1" }}>
              <Select label="Country of incorporation" value={form.countryOfIncorporation} onChange={setField("countryOfIncorporation")} options={COUNTRIES} required />
            </div>
            <Input label="Annual turnover" value={form.annualTurnover} onChange={setField("annualTurnover")} type="number" required />
            <Select label="Currency" value={form.currency} onChange={setField("currency")} options={[{ value: "GBP", label: "GBP" }, { value: "EUR", label: "EUR" }, { value: "USD", label: "USD" }]} required />
            <Input label="Contact person" value={form.contactName} onChange={setField("contactName")} required />
            <Input label="Email" type="email" value={form.email} onChange={setField("email")} required />
            <Input label="Phone" value={form.phone} onChange={setField("phone")} placeholder="+358 ..." required />
          </div>
        </div>
      </Card>



      <Card style={{ marginBottom: 18 }}>
        <div style={{ padding: "24px 26px" }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>Group 1: Financial Products</h2>
          <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: "0 0 4px", fontWeight: 500 }}>Select the products</p>
          <p style={{ fontSize: 12, color: TOKENS.textMuted, margin: "0 0 14px" }}>Select one or more standard banking and financing products. Click any product to see full details and terms.</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {financialProducts.map((p) => renderProductCard(p, selectedFinancialProducts, selectedFinancialProducts, setSelectedFinancialProducts))}
          </div>
        </div>
      </Card>

      <Card style={{ marginBottom: 22 }}>
        <div style={{ padding: "24px 26px" }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, color: TOKENS.dark, margin: "0 0 6px" }}>Group 2: Asset Management Products</h2>
          <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: "0 0 14px" }}>Select one or more investment and treasury offerings. Click any product to see full details and terms.</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {assetManagementProducts.map((p) => renderProductCard(p, selectedAssetProducts, selectedAssetProducts, setSelectedAssetProducts))}
          </div>
        </div>
      </Card>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          onClick={() => {
            if (onProceedToKYC) {
              onProceedToKYC({
                companyName: form.companyName,
                vatNumber: form.vatNumber,
                countryOfIncorporation: form.countryOfIncorporation,
                annualTurnover: Number(form.annualTurnover),
                currency: form.currency,
                contactName: form.contactName,
                email: form.email,
                phone: form.phone,
                financialProducts: financialProducts.filter((product) => selectedFinancialProducts.includes(product.id)).map((product) => ({ id: product.id, name: product.name })),
                assetManagementProducts: assetManagementProducts.filter((product) => selectedAssetProducts.includes(product.id)).map((product) => ({ id: product.id, name: product.name })),
              });
            }
          }}
          disabled={!form.companyName || !form.vatNumber || !form.countryOfIncorporation || !form.annualTurnover || !form.currency || !form.contactName || !form.email || !form.phone || !hasSelections}
          style={{
            padding: "12px 24px",
            background: accent,
            color: TOKENS.white,
            border: "none",
            borderRadius: TOKENS.radius,
            fontSize: 14,
            fontWeight: 700,
            fontFamily: TOKENS.font,
            cursor: (!form.companyName || !form.vatNumber || !form.countryOfIncorporation || !form.annualTurnover || !form.currency || !form.contactName || !form.email || !form.phone || !hasSelections) ? "not-allowed" : "pointer",
            opacity: (!form.companyName || !form.vatNumber || !form.countryOfIncorporation || !form.annualTurnover || !form.currency || !form.contactName || !form.email || !form.phone || !hasSelections) ? 0.6 : 1,
          }}
        >
          Proceed to Company Info
        </button>
      </div>
    </div>
  );
}

function NewCustomerPage({ branding, onSwitchPersona, onOpenBusinessRegistration }) {
  const accent = branding?.accentColor || TOKENS.orange;
  const products = [
    { icon: <I.Wallet />, title: "Current Account", desc: "Everyday banking with no monthly fees, instant transfers, and a free debit card.", badge: "Most popular", badgeColor: accent, cta: "Open account" },
    { icon: <I.CreditCard />, title: "Savings Account", desc: "Earn up to 3.5% AER on your savings with no lock-in period.", badge: "High interest", badgeColor: TOKENS.success, cta: "Start saving" },
    { icon: <I.FileText />, title: "Personal Loan", desc: "Flexible loans from €1,000 to €50,000 with competitive fixed rates.", badge: "", badgeColor: "", cta: "Check my rate" },
    { icon: <I.Building />, title: "Business Banking", desc: "Accounts, payments, and financing tailored to Finnish businesses.", badge: "For companies", badgeColor: TOKENS.info, cta: "Get started" },
  ];
  const reasons = [
    { icon: <I.Shield />, title: "100% secure", desc: "Protected by Finnish deposit guarantee up to €100,000. Bank-grade encryption." },
    { icon: <I.Globe />, title: "Online & mobile", desc: "Full-featured mobile app. Available 24/7, no branch visit needed." },
    { icon: <I.Activity />, title: "Real-time", desc: "Instant notifications, live balances, and same-day transfers within Finland." },
    { icon: <I.Layers />, title: "All in one place", desc: "Banking, savings, loans, and investments under a single login." },
  ];
  return (
    <div style={{ background: TOKENS.bg, minHeight: "100%", fontFamily: TOKENS.font }}>
      {/* Hero */}
      <div style={{ backgroundImage: "linear-gradient(rgba(0, 32, 91, 0.55), rgba(0, 32, 91, 0.55)), url('/hello-screen.png')", backgroundSize: "cover", backgroundPosition: "center 32%", backgroundRepeat: "no-repeat", padding: "80px 24px 72px", textAlign: "center" }}>
        <div style={{ maxWidth: 680, margin: "0 auto" }}>
          <span style={{ display: "inline-block", background: "rgba(255,255,255,0.12)", color: TOKENS.white, fontSize: 36, fontWeight: 700, letterSpacing: 1.2, padding: "12px 24px", borderRadius: 20, marginBottom: 24, lineHeight: 1.2 }}>{branding?.landingTitle || "Welcome to OP Financial Group"}</span>
          <h1 style={{ fontSize: 44, fontWeight: 800, color: TOKENS.white, margin: "0 0 20px", lineHeight: 1.15, letterSpacing: -1 }}>Banking made simple.</h1>
          <p style={{ fontSize: 18, color: "rgba(255,255,255,0.75)", margin: "0 0 40px", lineHeight: 1.6 }}>Open an account in minutes. No paperwork, no branch visit, no fees to get started.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button onClick={() => onSwitchPersona("retail")} style={{ padding: "14px 32px", background: accent, color: TOKENS.white, border: "none", borderRadius: TOKENS.radius, fontSize: 15, fontWeight: 700, fontFamily: TOKENS.font, cursor: "pointer", boxShadow: `0 4px 20px ${accent}55` }}>Open personal account</button>
            <button onClick={() => onSwitchPersona("business")} style={{ padding: "14px 32px", background: "rgba(255,255,255,0.12)", color: TOKENS.white, border: "1px solid rgba(255,255,255,0.3)", borderRadius: TOKENS.radius, fontSize: 15, fontWeight: 700, fontFamily: TOKENS.font, cursor: "pointer" }}>Business banking</button>
          </div>
        </div>
      </div>
      {/* Products */}
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "64px 24px 0" }}>
        <h2 style={{ fontSize: 28, fontWeight: 800, color: TOKENS.dark, margin: "0 0 8px", textAlign: "center", letterSpacing: -0.5 }}>Products & services</h2>
        <p style={{ fontSize: 15, color: TOKENS.textSecondary, textAlign: "center", margin: "0 0 40px" }}>Everything you need to manage your money.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 20, marginBottom: 64 }}>
          {products.map(pr => (
            <div key={pr.title} style={{ background: TOKENS.white, border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusLg, padding: 28, display: "flex", flexDirection: "column", gap: 14, boxShadow: TOKENS.shadow }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                <div style={{ width: 44, height: 44, borderRadius: TOKENS.radiusSm, background: TOKENS.orangeLight, color: accent, display: "flex", alignItems: "center", justifyContent: "center" }}>{pr.icon}</div>
                {pr.badge && <span style={{ fontSize: 10, fontWeight: 700, color: pr.badgeColor, background: pr.badgeColor + "18", border: `1px solid ${pr.badgeColor}33`, borderRadius: 20, padding: "3px 9px", letterSpacing: 0.3, textTransform: "uppercase" }}>{pr.badge}</span>}
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>{pr.title}</h3>
                <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: 0, lineHeight: 1.6 }}>{pr.desc}</p>
              </div>
              {pr.title === "Business Banking" ? (
                <a
                  href="#business-account-registration"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenBusinessRegistration();
                  }}
                  style={{ marginTop: "auto", display: "inline-flex", alignItems: "center", gap: 6, color: accent, fontSize: 13, fontWeight: 700, fontFamily: TOKENS.font, cursor: "pointer", textDecoration: "none" }}
                >
                  {pr.cta} <I.ArrowRight />
                </a>
              ) : (
                <button style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: accent, fontSize: 13, fontWeight: 700, fontFamily: TOKENS.font, cursor: "pointer", padding: 0 }}>{pr.cta} <I.ArrowRight /></button>
              )}
            </div>
          ))}
        </div>
        {/* Why us */}
        <div style={{ background: TOKENS.white, border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusLg, padding: "48px 40px", marginBottom: 64, boxShadow: TOKENS.shadow }}>
          <h2 style={{ fontSize: 24, fontWeight: 800, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.4 }}>Why choose us?</h2>
          <p style={{ fontSize: 14, color: TOKENS.textSecondary, margin: "0 0 36px" }}>Trusted by over 2 million customers across Finland.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 28 }}>
            {reasons.map(r => (
              <div key={r.title} style={{ display: "flex", gap: 16 }}>
                <div style={{ width: 40, height: 40, borderRadius: TOKENS.radiusSm, background: TOKENS.orangeLight, color: accent, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{r.icon}</div>
                <div><h4 style={{ fontSize: 14, fontWeight: 700, color: TOKENS.dark, margin: "0 0 6px" }}>{r.title}</h4><p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: 0, lineHeight: 1.6 }}>{r.desc}</p></div>
              </div>
            ))}
          </div>
        </div>
        {/* CTA banner */}
        <div style={{ background: `linear-gradient(135deg, ${accent} 0%, ${TOKENS.navy} 120%)`, borderRadius: TOKENS.radiusLg, padding: "40px 48px", marginBottom: 64, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
          <div>
            <h3 style={{ fontSize: 22, fontWeight: 800, color: TOKENS.white, margin: "0 0 8px", letterSpacing: -0.3 }}>Ready to get started?</h3>
            <p style={{ fontSize: 14, color: "rgba(255,255,255,0.8)", margin: 0 }}>Takes less than 5 minutes. Your details are safe with us.</p>
          </div>
          <button onClick={() => onSwitchPersona("retail")} style={{ padding: "13px 28px", background: TOKENS.white, color: TOKENS.navy, border: "none", borderRadius: TOKENS.radius, fontSize: 14, fontWeight: 700, fontFamily: TOKENS.font, cursor: "pointer", whiteSpace: "nowrap" }}>Open account now</button>
        </div>
      </div>
    </div>
  );
}

function CustomerPortal({ branding }) {
  const [persona, setPersona] = useState("retail");
  const [page, setPage] = useState("home");
  const [newCustomerPage, setNewCustomerPage] = useState("landing");
  const [kycRegistrationData, setKycRegistrationData] = useState(null);
  const nav = useCallback(p => { setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }, []);

  const switchPersona = useCallback(p => {
    setPersona(p);
    setPage("home");
    if (p !== "new") {
      setNewCustomerPage("landing");
      setKycRegistrationData(null);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openBusinessRegistrationPage = useCallback(() => {
    setPersona("new");
    setNewCustomerPage("business-registration");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const openKYCPage = useCallback((registrationData) => {
    setKycRegistrationData(registrationData);
    setNewCustomerPage("business-kyc");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const renderPage = () => {
    if (persona === "new") {
      if (newCustomerPage === "business-kyc") {
        return <BusinessKYCPage branding={branding} registrationData={kycRegistrationData} onBack={() => setNewCustomerPage("business-registration")} />;
      }
      if (newCustomerPage === "business-registration") {
        return <BusinessAccountRegistrationPage branding={branding} onBack={() => setNewCustomerPage("landing")} onProceedToKYC={openKYCPage} />;
      }
      return <NewCustomerPage branding={branding} onSwitchPersona={switchPersona} onOpenBusinessRegistration={openBusinessRegistrationPage} />;
    }
    switch (page) {
      case "home": return <CustomerHome persona={persona} onNavigate={nav} />;
      case "transfer": return <CustomerTransfer persona={persona} onNavigate={nav} />;
      case "loan": return <CustomerLoan persona={persona} onNavigate={nav} />;
      case "details": return <CustomerDetails persona={persona} onNavigate={nav} />;
      case "requests": return <CustomerRequests persona={persona} onNavigate={nav} />;
      default: return <CustomerHome persona={persona} onNavigate={nav} />;
    }
  };

  return <div style={{ background: TOKENS.bg, minHeight: "100%", fontFamily: TOKENS.font }}>
    {/* Customer header */}
    <header style={{ background: TOKENS.white, borderBottom: `1px solid ${TOKENS.border}` }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 88 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <BrandMark branding={branding} textColor={TOKENS.dark} size={56} fontFamily={TOKENS.font} />
          {persona !== "new" && (
            <nav style={{ display: "flex", gap: 4 }}>
              {[{ key: "home", label: "Overview", icon: <I.Home /> }, { key: "requests", label: "Requests", icon: <I.Activity /> }].map(({ key, label, icon }) => <button key={key} onClick={() => nav(key)} style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 16px", background: page === key ? TOKENS.orangeLight : "transparent", color: page === key ? TOKENS.orange : TOKENS.textSecondary, border: "none", borderRadius: TOKENS.radiusSm, cursor: "pointer", fontSize: 14, fontWeight: 600, fontFamily: TOKENS.font }}>{icon}{label}</button>)}
            </nav>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "flex", background: TOKENS.bg, borderRadius: 8, padding: 3, border: `1px solid ${TOKENS.border}` }}>
            {[["retail", <I.User key="u" />, "Personal"], ["business", <I.Building key="b" />, "Business"]].map(([p, icon, label]) => (
              <button key={p} onClick={() => switchPersona(p)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", background: persona === p ? TOKENS.white : "transparent", boxShadow: persona === p ? "0 1px 3px rgba(0,0,0,0.08)" : "none", color: persona === p ? TOKENS.dark : TOKENS.textSecondary, border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: TOKENS.font }}>{icon}{label}</button>
            ))}
            <button onClick={() => switchPersona("new")} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", background: persona === "new" ? TOKENS.orange : "transparent", boxShadow: persona === "new" ? "0 1px 3px rgba(0,0,0,0.12)" : "none", color: persona === "new" ? TOKENS.white : TOKENS.orange, border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 700, fontFamily: TOKENS.font }}
            ><I.User />New Customer</button>
          </div>
          {persona !== "new" && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 4, color: TOKENS.success, fontSize: 11, fontWeight: 600 }}><I.Lock /><span>Secure</span></div>
              <div style={{ width: 28, height: 28, borderRadius: "50%", background: TOKENS.navy, display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ color: TOKENS.white, fontSize: 11, fontWeight: 700 }}>{persona === "retail" ? "EV" : "MK"}</span></div>
            </>
          )}
        </div>
      </div>
    </header>
    <main style={{ maxWidth: persona === "new" ? "100%" : 1200, margin: persona === "new" ? 0 : "0 auto", padding: persona === "new" ? 0 : "32px 24px 64px" }}>{renderPage()}</main>
  </div>;
}

// ═══════════════════════════════════════════════════════════════════
//  SECTION 2: COMPLIANCE DASHBOARD (Dark theme)
//  (Compact version — dashboard + case list + case detail)
// ═══════════════════════════════════════════════════════════════════

const T = { bg: "#0B0E14", surface: "#12161F", surfaceHover: "#181D29", surfaceAlt: "#161B26", border: "#1E2533", borderLight: "#252D3D", text: "#E2E8F0", textSecondary: "#8B95A8", textMuted: "#556078", accent: "#3B82F6", accentLight: "#60A5FA", accentBg: "rgba(59,130,246,0.08)", accentBorder: "rgba(59,130,246,0.25)", red: "#EF4444", redBg: "rgba(239,68,68,0.08)", redBorder: "rgba(239,68,68,0.25)", amber: "#F59E0B", amberBg: "rgba(245,158,11,0.08)", amberBorder: "rgba(245,158,11,0.25)", green: "#10B981", greenBg: "rgba(16,185,129,0.08)", greenBorder: "rgba(16,185,129,0.25)", purple: "#8B5CF6", purpleBg: "rgba(139,92,246,0.08)", white: "#FFFFFF", radius: "8px", radiusSm: "6px", radiusLg: "12px", font: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif", mono: "'IBM Plex Mono', 'SF Mono', monospace" };

function RiskBadge({ level }) { const m = { HIGH: { bg: T.redBg, b: T.redBorder, c: T.red }, MEDIUM: { bg: T.amberBg, b: T.amberBorder, c: T.amber }, LOW: { bg: T.greenBg, b: T.greenBorder, c: T.green } }; const s = m[level] || m.LOW; return <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.c, border: `1px solid ${s.b}`, letterSpacing: 0.5, textTransform: "uppercase" }}>{level}</span>; }
function StateBadge({ state }) { const normalizedState = String(state || "OPEN"); const m = { OPEN: { bg: T.accentBg, b: T.accentBorder, c: T.accent }, IN_REVIEW: { bg: T.amberBg, b: T.amberBorder, c: T.amber }, ESCALATED: { bg: T.redBg, b: T.redBorder, c: T.red }, RESOLVED: { bg: T.greenBg, b: T.greenBorder, c: T.green } }; const s = m[normalizedState] || m.OPEN; return <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.c, border: `1px solid ${s.b}`, textTransform: "capitalize" }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: s.c }} />{normalizedState.replace("_", " ")}</span>; }
function DCard({ children, style }) { return <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusLg, ...style }}>{children}</div>; }

const MOCK_CASES = [
  { caseId: "COMP-2026-0089", type: "money-transfer", customerName: "Ari Mäkinen", customerId: "FI-100567890", persona: "retail", riskLevel: "HIGH", state: "OPEN", flagReason: "Transfer €49,500 exceeds threshold. Destination: Malta (high-risk). No prior history with beneficiary.", amount: "49 500 €", createdAt: "2026-04-15T08:12:00Z", assignee: null, recommendedActions: ["Verify source of funds", "Request proof of business relationship", "Cross-reference sanctions screening", "Contact customer for KYC"], auditTrail: [{ timestamp: "2026-04-15T08:12:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: amount threshold + high-risk jurisdiction" }, { timestamp: "2026-04-15T08:12:01Z", actor: "Risk Engine", action: "Risk assessment", detail: "Score: 87/100 — HIGH RISK" }, { timestamp: "2026-04-15T08:15:00Z", actor: "System", action: "Sanctions screening", detail: "No direct matches. 1 partial name match for review." }] },
  { caseId: "COMP-2026-0088", type: "loan-application", customerName: "Nordic Solutions Oy", customerId: "FI-BIZ-00456789", persona: "business", riskLevel: "MEDIUM", state: "IN_REVIEW", flagReason: "Financing €500,000. Company < 2 years old. Turnover discrepancy: declared €2.4M vs registry €1.8M.", amount: "500 000 €", createdAt: "2026-04-14T14:30:00Z", assignee: "Kaisa Nieminen", recommendedActions: ["Request verified financial statements", "Verify company registration via PRH", "Escalate turnover discrepancy", "Request business plan"], auditTrail: [{ timestamp: "2026-04-14T14:30:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: company age + turnover discrepancy" }, { timestamp: "2026-04-14T14:30:02Z", actor: "Risk Engine", action: "Risk assessment", detail: "Score: 62/100 — MEDIUM RISK" }, { timestamp: "2026-04-14T15:10:00Z", actor: "Kaisa Nieminen", action: "Case assigned", detail: "Assigned for manual review" }, { timestamp: "2026-04-14T16:45:00Z", actor: "Kaisa Nieminen", action: "Note added", detail: "Requested financial statements. Awaiting response." }] },
  { caseId: "COMP-2026-0087", type: "money-transfer", customerName: "Liisa Korhonen", customerId: "FI-100234999", persona: "retail", riskLevel: "HIGH", state: "ESCALATED", flagReason: "Multiple rapid transfers €28,000 in 48h to 4 beneficiaries. Structuring pattern. No prior history > €1,000.", amount: "28 000 €", createdAt: "2026-04-13T11:20:00Z", assignee: "Mikko Virtanen", recommendedActions: ["File SAR with Finnish FIU", "Freeze outgoing transfers", "Request customer interview", "Escalate to Head of Compliance"], auditTrail: [{ timestamp: "2026-04-13T11:20:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: structuring pattern" }, { timestamp: "2026-04-13T11:20:01Z", actor: "Risk Engine", action: "Risk assessment", detail: "Score: 94/100 — HIGH RISK" }, { timestamp: "2026-04-13T14:30:00Z", actor: "Mikko Virtanen", action: "Transfers frozen", detail: "Outgoing transfers suspended" }, { timestamp: "2026-04-14T09:15:00Z", actor: "Mikko Virtanen", action: "Escalated", detail: "Recommending SAR filing" }] },
  { caseId: "COMP-2026-0086", type: "customer-details-update", customerName: "Juhani Peltonen", customerId: "FI-100345678", persona: "retail", riskLevel: "LOW", state: "RESOLVED", flagReason: "Address change to P.O. Box. Automatic verification failed.", amount: null, createdAt: "2026-04-12T09:45:00Z", assignee: "Kaisa Nieminen", recommendedActions: ["Verify via postal letter", "Confirm identity"], auditTrail: [{ timestamp: "2026-04-12T09:45:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: P.O. Box + verification failure" }, { timestamp: "2026-04-14T08:01:00Z", actor: "System", action: "Resolved", detail: "Verification successful" }] },
];

const DASH_STATS = { byState: [{ state: "Open", count: 1, color: T.accent }, { state: "In Review", count: 2, color: T.amber }, { state: "Escalated", count: 1, color: T.red }, { state: "Resolved", count: 2, color: T.green }], byRisk: [{ risk: "High", count: 2, color: T.red }, { risk: "Medium", count: 2, color: T.amber }, { risk: "Low", count: 2, color: T.green }], trend: [{ week: "W11", cases: 3, resolved: 2 }, { week: "W12", cases: 5, resolved: 4 }, { week: "W13", cases: 4, resolved: 3 }, { week: "W14", cases: 7, resolved: 5 }, { week: "W15", cases: 6, resolved: 2 }] };

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: "10px 14px", fontSize: 12 }}><p style={{ color: T.text, fontWeight: 600, margin: "0 0 6px" }}>{label}</p>{payload.map((p, i) => <p key={i} style={{ color: p.color, margin: "2px 0" }}>{p.name}: {p.value}</p>)}</div>;
}

function ComplianceDashboardPage({ onNav, onSelect, cases }) {
  const normalizeState = c => c.state || c.complianceState || (c.processState === "COMPLETED" ? "RESOLVED" : "OPEN");
  const parseTs = value => {
    if (!value) return null;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  };
  const findResolvedAt = c => {
    if (c.resolvedAt || c.closedAt || c.endDate) return c.resolvedAt || c.closedAt || c.endDate;
    if (!Array.isArray(c.auditTrail)) return null;
    const resolvedEntry = [...c.auditTrail].reverse().find(entry => /resolved|closed|approved/i.test(String(entry?.action || "")));
    return resolvedEntry?.timestamp || null;
  };

  const normalizedCases = cases.map(c => ({ ...c, _state: normalizeState(c) }));
  const openCases = normalizedCases.filter(c => c._state !== "RESOLVED");
  const highCases = normalizedCases.filter(c => c.riskLevel === "HIGH" && c._state !== "RESOLVED");
  const resolvedCases = normalizedCases.filter(c => c._state === "RESOLVED");
  const processingDurationsHours = resolvedCases
    .map(c => {
      const startedAt = parseTs(c.createdAt || c.startDate);
      const endedAt = parseTs(findResolvedAt(c));
      if (startedAt === null || endedAt === null || endedAt < startedAt) return null;
      return (endedAt - startedAt) / (1000 * 60 * 60);
    })
    .filter(hours => hours !== null);
  const avgProcessingHours = processingDurationsHours.length > 0
    ? (processingDurationsHours.reduce((sum, hours) => sum + hours, 0) / processingDurationsHours.length)
    : null;
  const SLA_TARGET_HOURS = 72;
  const slaCompliantCount = processingDurationsHours.filter(hours => hours <= SLA_TARGET_HOURS).length;
  const slaCompliancePct = processingDurationsHours.length > 0
    ? Math.round((slaCompliantCount / processingDurationsHours.length) * 100)
    : null;
  const criticalEscalations = normalizedCases.filter(c => c._state === "ESCALATED" && (c.riskLevel === "HIGH" || Number(c.riskScore) >= 80)).length;

  const byState = [
    { state: "Open", count: normalizedCases.filter(c => c._state === "OPEN").length, color: T.accent },
    { state: "In Review", count: normalizedCases.filter(c => c._state === "IN_REVIEW").length, color: T.amber },
    { state: "Escalated", count: normalizedCases.filter(c => c._state === "ESCALATED").length, color: T.red },
    { state: "Resolved", count: normalizedCases.filter(c => c._state === "RESOLVED").length, color: T.green },
  ];
  const byRisk = [
    { risk: "High", count: normalizedCases.filter(c => c.riskLevel === "HIGH").length, color: T.red },
    { risk: "Medium", count: normalizedCases.filter(c => c.riskLevel === "MEDIUM").length, color: T.amber },
    { risk: "Low", count: normalizedCases.filter(c => c.riskLevel === "LOW").length, color: T.green },
  ];

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: "0 0 24px" }}>Compliance Dashboard</h1>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 24 }}>
      {[{ l: "In-Flight", v: openCases.length, c: T.accent }, { l: "High Risk", v: highCases.length, c: T.red }, { l: "In Review", v: normalizedCases.filter(c => c._state === "IN_REVIEW").length, c: T.amber }, { l: "Resolved", v: resolvedCases.length, c: T.green }].map(s => <DCard key={s.l} style={{ padding: "20px 22px" }}><p style={{ fontSize: 12, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8, margin: 0 }}>{s.l}</p><p style={{ fontSize: 32, fontWeight: 700, color: s.c, margin: "8px 0 0", letterSpacing: -1 }}>{s.v}</p></DCard>)}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14, marginBottom: 24 }}>
      {[{ l: "Avg Case Processing", v: avgProcessingHours !== null ? `${avgProcessingHours.toFixed(1)} h` : "—", c: T.accent, hint: "Resolved cases only" }, { l: "SLA Compliance", v: slaCompliancePct !== null ? `${slaCompliancePct}%` : "—", c: T.green, hint: `Target: <= ${SLA_TARGET_HOURS}h` }, { l: "Critical Escalations", v: criticalEscalations, c: T.red, hint: "Escalated and high risk" }].map(s => <DCard key={s.l} style={{ padding: "18px 22px" }}><p style={{ fontSize: 12, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8, margin: 0 }}>{s.l}</p><p style={{ fontSize: 30, fontWeight: 700, color: s.c, margin: "8px 0 2px", letterSpacing: -0.8 }}>{s.v}</p><p style={{ fontSize: 11, color: T.textMuted, margin: 0 }}>{s.hint}</p></DCard>)}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 24 }}>
      <DCard style={{ padding: "20px 22px" }}><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>By Status</h3><ResponsiveContainer width="100%" height={180}><BarChart data={byState} barSize={28}><CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} /><XAxis dataKey="state" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="count" name="Cases" radius={[4,4,0,0]}>{byState.map((e,i) => <Cell key={i} fill={e.color} />)}</Bar></BarChart></ResponsiveContainer></DCard>
      <DCard style={{ padding: "20px 22px" }}><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>Risk Distribution</h3><div style={{ display: "flex", alignItems: "center", gap: 16 }}><ResponsiveContainer width="55%" height={180}><PieChart><Pie data={byRisk} innerRadius={45} outerRadius={72} paddingAngle={3} dataKey="count" nameKey="risk">{byRisk.map((e,i) => <Cell key={i} fill={e.color} stroke={T.surface} strokeWidth={2} />)}</Pie><Tooltip content={<ChartTooltip />} /></PieChart></ResponsiveContainer><div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{byRisk.map(r => <div key={r.risk} style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: r.color }} /><span style={{ fontSize: 12, color: T.textSecondary }}>{r.risk}</span><span style={{ fontSize: 14, fontWeight: 700, color: T.text, marginLeft: "auto" }}>{r.count}</span></div>)}</div></div></DCard>
      <DCard style={{ padding: "20px 22px" }}><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>Weekly Trend</h3><ResponsiveContainer width="100%" height={180}><AreaChart data={DASH_STATS.trend}><defs><linearGradient id="gC" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={T.accent} stopOpacity={0.3} /><stop offset="100%" stopColor={T.accent} stopOpacity={0} /></linearGradient><linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={T.green} stopOpacity={0.3} /><stop offset="100%" stopColor={T.green} stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} /><XAxis dataKey="week" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip content={<ChartTooltip />} /><Area type="monotone" dataKey="cases" name="Opened" stroke={T.accent} fill="url(#gC)" strokeWidth={2} /><Area type="monotone" dataKey="resolved" name="Resolved" stroke={T.green} fill="url(#gR)" strokeWidth={2} /></AreaChart></ResponsiveContainer></DCard>
    </div>
    <DCard style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ padding: "16px 22px", borderBottom: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}><div style={{ display: "flex", alignItems: "center", gap: 8 }}><I.AlertTriangle s={16} /><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: 0 }}>Priority Cases</h3></div><button onClick={() => onNav("cases")} style={{ padding: "5px 12px", borderRadius: 6, border: `1px solid ${T.border}`, background: T.surface, color: T.text, fontSize: 12, fontWeight: 600, fontFamily: T.font, cursor: "pointer" }}>View all</button></div>
      {highCases.map((c, i) => { const taskCount = c.openTaskCount ?? 0; const incident = c.hasIncident ?? false; return <div key={c.caseId} onClick={() => onSelect(c)} style={{ display: "grid", gridTemplateColumns: "120px 1fr 100px 100px 120px 60px 30px", padding: "14px 22px", borderBottom: i < highCases.length - 1 ? `1px solid ${T.border}` : "none", alignItems: "center", cursor: "pointer", transition: "background 0.1s" }} onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover} onMouseLeave={e => e.currentTarget.style.background = "transparent"}><span style={{ fontSize: 12, fontWeight: 600, color: T.accentLight, fontFamily: T.mono }}>{c.caseId}</span><div><div style={{ display: "flex", alignItems: "center", gap: 6 }}><p style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: 0 }}>{c.customerName}</p>{incident && <span title="Active incident" style={{ fontSize: 10, fontWeight: 700, color: T.amber, background: T.amberBg, border: `1px solid ${T.amberBorder}`, borderRadius: 4, padding: "1px 5px" }}>⚠</span>}</div><p style={{ fontSize: 11, color: T.textMuted, margin: "2px 0 0" }}>{(c.type || c.requestType || c.processDefinitionId || "").replace(/-/g, " ")}</p></div><span style={{ fontSize: 12, fontWeight: 600, color: T.text, fontFamily: T.mono }}>{c.amount || "—"}</span><RiskBadge level={c.riskLevel} /><StateBadge state={c._state} /><span style={{ fontSize: 12, fontWeight: 600, color: taskCount > 0 ? T.accentLight : T.textMuted }}>{taskCount > 0 ? `${taskCount} task${taskCount !== 1 ? "s" : ""}` : "—"}</span><span style={{ color: T.textMuted }}><I.ChevronRight /></span></div>; })}
    </DCard>
  </div>;
}

function FilterButton({ label, value, currentFilter, onFilterChange }) {
  return <button onClick={() => onFilterChange(value)} style={{ padding: "5px 12px", borderRadius: 6, border: `1px solid ${currentFilter === value ? T.accentBorder : T.border}`, background: currentFilter === value ? T.accentBg : "transparent", color: currentFilter === value ? T.accentLight : T.textSecondary, fontSize: 12, fontWeight: 600, fontFamily: T.font, cursor: "pointer" }}>{label}</button>;
}

function ComplianceCases({ onSelect, cases }) {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const filtered = cases.filter(c => { const effectiveState = c.complianceState || c.state; if (filter !== "ALL" && effectiveState !== filter) return false; if (search && !c.customerName?.toLowerCase().includes(search.toLowerCase()) && !c.caseId.toLowerCase().includes(search.toLowerCase())) return false; return true; });

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: "0 0 24px" }}>Compliance Cases</h1>
    <DCard style={{ padding: "14px 20px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}`, flex: "0 0 220px" }}><I.Search /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search..." style={{ background: "transparent", border: "none", outline: "none", color: T.text, fontSize: 12, fontFamily: T.font, width: "100%" }} /></div>
        <div style={{ display: "flex", gap: 4 }}><FilterButton label="All" value="ALL" currentFilter={filter} onFilterChange={setFilter} /><FilterButton label="Open" value="OPEN" currentFilter={filter} onFilterChange={setFilter} /><FilterButton label="In Review" value="IN_REVIEW" currentFilter={filter} onFilterChange={setFilter} /><FilterButton label="Escalated" value="ESCALATED" currentFilter={filter} onFilterChange={setFilter} /><FilterButton label="Resolved" value="RESOLVED" currentFilter={filter} onFilterChange={setFilter} /></div>
      </div>
    </DCard>
    <DCard style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: "110px 1fr 100px 90px 110px 64px 80px", padding: "12px 22px", background: T.surfaceAlt, borderBottom: `1px solid ${T.border}`, fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: 0.6 }}><span>Case</span><span>Customer</span><span>Amount</span><span>Risk</span><span>Status</span><span>Tasks</span><span>Date</span></div>
      {filtered.map((c, i) => { const effectiveState = c.complianceState || c.state; const taskCount = c.openTaskCount ?? 0; const incident = c.hasIncident ?? false; return <div key={c.caseId} onClick={() => onSelect(c)} style={{ display: "grid", gridTemplateColumns: "110px 1fr 100px 90px 110px 64px 80px", padding: "14px 22px", borderBottom: i < filtered.length - 1 ? `1px solid ${T.border}` : "none", alignItems: "center", cursor: "pointer" }} onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover} onMouseLeave={e => e.currentTarget.style.background = "transparent"}><span style={{ fontSize: 12, fontWeight: 600, color: T.accentLight, fontFamily: T.mono }}>{c.caseId}</span><div><div style={{ display: "flex", alignItems: "center", gap: 6 }}><p style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: 0 }}>{c.customerName}</p>{incident && <span title="Active incident" style={{ fontSize: 10, fontWeight: 700, color: T.amber, background: T.amberBg, border: `1px solid ${T.amberBorder}`, borderRadius: 4, padding: "1px 5px" }}>⚠ Incident</span>}</div><p style={{ fontSize: 11, color: T.textMuted, margin: "2px 0 0" }}>{c.customerId}</p></div><span style={{ fontSize: 12, fontFamily: T.mono, color: T.text }}>{c.amount || "—"}</span><RiskBadge level={c.riskLevel} /><StateBadge state={effectiveState} /><span style={{ fontSize: 12, fontWeight: 600, color: taskCount > 0 ? T.accentLight : T.textMuted }}>{taskCount > 0 ? taskCount : "—"}</span><span style={{ fontSize: 11, color: T.textMuted }}>{new Date(c.createdAt || c.startDate).toLocaleDateString("fi-FI")}</span></div>; })}
    </DCard>
  </div>;
}

const ACTIVE_COMPLIANCE_USER = "Kaisa Nieminen";

function parseTaskFormSchema(formSchema) {
  if (!formSchema?.schema) return null;

  try {
    return typeof formSchema.schema === "string" ? JSON.parse(formSchema.schema) : formSchema.schema;
  } catch {
    return null;
  }
}

function collectFormFieldKeys(schema) {
  const keys = new Set();

  const walk = (node) => {
    if (!node) return;

    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }

    if (typeof node !== "object") return;

    if (typeof node.key === "string" && node.key.trim()) {
      keys.add(node.key);
    }

    // Common form-js nesting patterns.
    walk(node.components);

    if (Array.isArray(node.columns)) {
      for (const col of node.columns) {
        walk(col?.components);
      }
    }

    if (Array.isArray(node.rows)) {
      for (const row of node.rows) {
        walk(row);
      }
    }
  };

  walk(schema?.components);
  return keys;
}

function pickFormDataForSchema(schema, rawVariables) {
  const values = rawVariables && typeof rawVariables === "object" ? rawVariables : {};
  const allowedKeys = collectFormFieldKeys(schema);
  if (allowedKeys.size === 0) return {};

  const filtered = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(values, key)) {
      filtered[key] = values[key];
    }
  }

  return filtered;
}

function parseMaybeJson(value) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function stripRequestMetadata(value) {
  const parsed = parseMaybeJson(value);

  if (Array.isArray(parsed)) {
    const first = parsed[0];
    if (first && typeof first === "object" && Object.prototype.hasOwnProperty.call(first, "body")) {
      return parseMaybeJson(first.body);
    }
    return first ?? null;
  }

  if (parsed && typeof parsed === "object" && Object.prototype.hasOwnProperty.call(parsed, "body")) {
    return parseMaybeJson(parsed.body);
  }

  return parsed;
}

function toDisplayString(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function flattenJsonToFields(value, basePath = "", fields = []) {
  const parsed = parseMaybeJson(value);

  if (parsed === null || parsed === undefined) {
    fields.push({ path: basePath || "value", value: "" });
    return fields;
  }

  if (typeof parsed !== "object") {
    fields.push({ path: basePath || "value", value: toDisplayString(parsed) });
    return fields;
  }

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      fields.push({ path: basePath || "value", value: "[]" });
      return fields;
    }
    parsed.forEach((item, index) => {
      const nextPath = basePath ? `${basePath}[${index}]` : `[${index}]`;
      flattenJsonToFields(item, nextPath, fields);
    });
    return fields;
  }

  const keys = Object.keys(parsed);
  if (keys.length === 0) {
    fields.push({ path: basePath || "value", value: "{}" });
    return fields;
  }

  keys.forEach((key) => {
    const nextPath = basePath ? `${basePath}.${key}` : key;
    flattenJsonToFields(parsed[key], nextPath, fields);
  });

  return fields;
}

function humanizeFieldSegment(segment) {
  const raw = String(segment || "").replace(/\[\d+\]/g, "");
  if (!raw) return "Field";

  const withoutExt = raw.replace(/Ext$/i, "");
  const spaced = withoutExt
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();

  const words = spaced.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "Field";

  const acronyms = new Set(["ai", "id", "kyc", "kyb", "pep", "ubo", "vat", "lei", "aml", "iban", "bic", "api"]);
  return words
    .map((word) => {
      const lower = word.toLowerCase();
      if (acronyms.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function inferCaseDetailFieldLabel(path, groupKey) {
  const normalizedPath = String(path || "").replace(/\[\d+\]/g, "").toLowerCase();
  const explicitLabels = {
    "extractedcompanyinfo.extractedfields.companynameext": "Company Name",
    "extractedcompanyinfo.extractedfields.companynumberext": "Company Registration Number",
    "extractedcompanyinfo.extractedfields.registrationnumberext": "Company Registration Number",
    "extractedcompanyinfo.extractedfields.vatnumberext": "VAT Number",
    "extractedcompanyinfo.extractedfields.leicodeext": "LEI Code",
    "extractedcompanyinfo.extractedfields.websiteext": "Company Website",
    "extractedcompanyinfo.extractedfields.industryext": "Industry",
    "extractedcompanyinfo.extractedfields.registrationcountryext": "Country of Incorporation",
    "extractedcompanyinfo.extractedfields.countryofincorporationext": "Country of Incorporation",
    "extractedcompanyinfo.extractedfields.annualrevenueext": "Annual Revenue",
    "extractedcompanyinfo.extractedfields.employeecountext": "Employee Count",
    "screeningresults.body.outcome": "Sanctions Screening Outcome",
    "screeningresults.body.screeningid": "Sanctions Screening Reference",
    "screeningresults.body.riskscore": "Sanctions Screening Risk Score",
    "screeningresults.body.reason": "Sanctions Screening Reason",
    "pepresults.body.outcome": "PEP Screening Outcome",
    "pepresults.body.pepstatus": "PEP Status",
    "pepresults.body.screeningid": "PEP Screening Reference",
    "mediaresults.body.outcome": "Adverse Media Screening Outcome",
    "mediaresults.body.risklevel": "Adverse Media Risk Level",
    "mediaresults.body.articlesfound": "Adverse Media Articles Found",
    "mediaresults.body.summary": "Adverse Media Summary",
  };

  if (explicitLabels[normalizedPath]) {
    return explicitLabels[normalizedPath];
  }

  if (groupKey === "responseAi") {
    return "AI Compliance Assessment";
  }

  const segments = String(path || "").split(".").filter(Boolean);
  const leaf = segments[segments.length - 1] || path;
  return humanizeFieldSegment(leaf);
}

function ComplianceTaskWorkspace({ task, currentUser, busyTaskKey, onClaim, onRelease, onComplete }) {
  const containerRef = useRef(null);
  const formRef = useRef(null);
  const schema = useMemo(() => parseTaskFormSchema(task?.formSchema), [task?.formSchema]);
  const initialFormValues = useMemo(() => pickFormDataForSchema(schema, task?.variables), [schema, task?.variables]);
  const [formData, setFormData] = useState(initialFormValues);
  const [formErrors, setFormErrors] = useState({});
  const [renderError, setRenderError] = useState("");

  useEffect(() => {
    setFormData(initialFormValues);
    setFormErrors({});
    setRenderError("");
  }, [initialFormValues, task?.userTaskKey]);

  useEffect(() => {
    if (!task || !containerRef.current || !schema) return undefined;

    const form = new CamundaForm({ container: containerRef.current });
    formRef.current = form;
    let disposed = false;

    const syncState = ({ data, errors }) => {
      if (disposed) return;
      setFormData(data || {});
      setFormErrors(errors || {});
    };

    form.on("changed", syncState);
    form.on("submit", syncState);

    (async () => {
      try {
        await form.importSchema(schema, initialFormValues);
        if (!disposed) {
          setFormData(initialFormValues);
          setRenderError("");
        }
      } catch (error) {
        if (!disposed) {
          setRenderError(error instanceof Error ? error.message : "Failed to load Camunda form");
        }
      }
    })();

    return () => {
      disposed = true;
      form.destroy();
      formRef.current = null;
    };
  }, [initialFormValues, schema, task?.userTaskKey]);

  if (!task) {
    return <DCard style={{ padding: "22px 24px" }}><p style={{ margin: 0, fontSize: 13, color: T.textMuted }}>Select a task to inspect the Camunda form and complete it.</p></DCard>;
  }

  const isBusy = busyTaskKey === task.userTaskKey;
  const isAssignedToCurrentUser = task.assignee === currentUser;
  const isClaimedBySomeoneElse = Boolean(task.assignee && task.assignee !== currentUser);
  const validationCount = Object.keys(formErrors || {}).length;

  const actionButtonStyle = (kind) => ({
    background: kind === "primary" ? T.accent : kind === "danger" ? T.red : T.surfaceAlt,
    color: kind === "secondary" ? T.text : T.white,
    border: `1px solid ${kind === "primary" ? T.accentBorder : kind === "danger" ? T.redBorder : T.border}`,
    borderRadius: T.radiusSm,
    padding: "9px 14px",
    fontSize: 12,
    fontWeight: 700,
    cursor: isBusy ? "wait" : "pointer",
    opacity: isBusy ? 0.7 : 1,
    fontFamily: T.font,
  });

  const handleComplete = async () => {
    if (!isAssignedToCurrentUser) return;

    if (formRef.current && schema) {
      const errors = formRef.current.validate();
      setFormErrors(errors || {});
      if (errors && Object.keys(errors).length > 0) return;
    }

    await onComplete(task, formData);
  };

  return <DCard style={{ padding: 22 }}>
    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 18 }}>
      <div>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: T.text, margin: "0 0 6px" }}>{task.name || task.taskDefinitionId || task.userTaskKey}</h3>
        <p style={{ fontSize: 12, color: T.textSecondary, margin: 0 }}>
          {task.taskDefinitionId || "User task"} · {task.formId || task.formKey || "No linked form"}
        </p>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: T.amber, background: T.amberBg, border: `1px solid ${T.amberBorder}`, borderRadius: 4, padding: "2px 8px" }}>{task.state}</span>
        {task.assignee ? <span style={{ fontSize: 11, color: T.textSecondary }}>Assigned: <strong style={{ color: T.text }}>{task.assignee}</strong></span> : <span style={{ fontSize: 11, color: T.textMuted }}>Unassigned</span>}
      </div>
    </div>

    {isClaimedBySomeoneElse && <div style={{ marginBottom: 16, padding: "10px 12px", background: T.redBg, border: `1px solid ${T.redBorder}`, borderRadius: T.radiusSm, fontSize: 12, color: T.red }}>
      This task is currently assigned to {task.assignee}. Claim it in Camunda or ask the assignee to release it before editing.
    </div>}

    {!schema && <div style={{ marginBottom: 16, padding: "10px 12px", background: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, fontSize: 12, color: T.textSecondary }}>
      No linked Camunda form was returned for this task.
    </div>}

    {renderError && <div style={{ marginBottom: 16, padding: "10px 12px", background: T.redBg, border: `1px solid ${T.redBorder}`, borderRadius: T.radiusSm, fontSize: 12, color: T.red }}>
      Failed to render the Camunda form: {renderError}
    </div>}

    {schema ? (
      <div style={{ position: "relative", border: `1px solid ${T.border}`, borderRadius: T.radiusSm, background: "#FFFFFF", overflow: "hidden", marginBottom: 16 }}>
        <style>{`
          .portal-form-theme,
          .portal-form-theme .fjs-container {
            background: ${T.surfaceAlt};
            color: ${T.text};
          }
          .portal-form-theme .fjs-form {
            color: ${T.text};
          }
          .portal-form-theme .fjs-form-field label,
          .portal-form-theme .fjs-form-field .fjs-label,
          .portal-form-theme .fjs-form-field .fjs-description,
          .portal-form-theme .fjs-form-field .fjs-vertical-layout,
          .portal-form-theme .fjs-form-field .fjs-text {
            color: ${T.textSecondary};
          }
          .portal-form-theme .fjs-form-field .fjs-input-group,
          .portal-form-theme .fjs-form-field .fjs-input,
          .portal-form-theme .fjs-form-field .fjs-radio,
          .portal-form-theme .fjs-form-field .fjs-check {
            color: ${T.text};
          }
          .portal-form-theme input,
          .portal-form-theme textarea,
          .portal-form-theme select {
            background: ${T.surface};
            color: ${T.text};
            border: 1px solid ${T.borderLight};
            border-radius: 8px;
          }
          .portal-form-theme input::placeholder,
          .portal-form-theme textarea::placeholder {
            color: ${T.textMuted};
          }
          .portal-form-theme input[type="checkbox"],
          .portal-form-theme input[type="radio"] {
            accent-color: ${T.accent};
          }
          .portal-form-theme option {
            background: ${T.surface};
            color: ${T.text};
          }
          .portal-form-theme input:focus,
          .portal-form-theme textarea:focus,
          .portal-form-theme select:focus {
            border-color: ${T.accentLight};
            box-shadow: 0 0 0 2px ${T.accentBg};
            outline: none;
          }
          .portal-form-theme .fjs-form-field .fjs-tooltip,
          .portal-form-theme .fjs-form-field .fjs-help {
            color: ${T.textMuted};
          }
          .portal-form-theme .fjs-form-field .fjs-alert,
          .portal-form-theme .fjs-form-field .fjs-error-message {
            color: ${T.red};
          }
          .portal-form-theme .fjs-filepicker,
          .portal-form-theme .fjs-taglist {
            background: ${T.surface};
            border: 1px solid ${T.borderLight};
            border-radius: 8px;
          }
          .portal-form-theme .fjs-button,
          .portal-form-theme button {
            border-radius: 8px;
          }
          .portal-form-theme .fjs-form-field.fjs-has-errors input,
          .portal-form-theme .fjs-form-field.fjs-has-errors textarea,
          .portal-form-theme .fjs-form-field.fjs-has-errors select {
            border-color: ${T.red};
          }
        `}</style>
        {isClaimedBySomeoneElse && <div style={{ position: "absolute", inset: 0, background: "rgba(11,14,20,0.55)", zIndex: 1 }} />}
        <div className="portal-form-theme" ref={containerRef} style={{ padding: 18, minHeight: 140 }} />
      </div>
    ) : null}

    {validationCount > 0 && <div style={{ marginBottom: 16, padding: "10px 12px", background: T.amberBg, border: `1px solid ${T.amberBorder}`, borderRadius: T.radiusSm, fontSize: 12, color: T.amber }}>
      The form still has {validationCount} validation error{validationCount === 1 ? "" : "s"}. Fix them before completing the task.
    </div>}

    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!task.assignee && <button onClick={() => onClaim(task)} disabled={isBusy} style={actionButtonStyle("primary")}>{isBusy ? "Claiming..." : "Assign to me"}</button>}
        {isAssignedToCurrentUser && <button onClick={() => onRelease(task)} disabled={isBusy} style={actionButtonStyle("secondary")}>{isBusy ? "Releasing..." : "Release task"}</button>}
      </div>
      <button onClick={handleComplete} disabled={isBusy || !isAssignedToCurrentUser} style={actionButtonStyle("danger")}>
        {isBusy ? "Completing..." : "Complete task"}
      </button>
    </div>
  </DCard>;
}

function ComplianceCaseDetail({ caseData: c, onBack }) {
  const fmt = ts => { const d = new Date(ts); return `${d.toLocaleDateString("fi-FI")} ${d.toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" })}`; };
  const [liveCase, setLiveCase] = useState(c);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [selectedTaskKey, setSelectedTaskKey] = useState(null);
  const [taskError, setTaskError] = useState("");
  const [taskInfo, setTaskInfo] = useState("");
  const [busyTaskKey, setBusyTaskKey] = useState("");
  const cView = liveCase || c;
  const processInstanceKey = cView.processInstanceKey;

  useEffect(() => {
    setLiveCase(c);
    setLastRefreshedAt(null);
  }, [c]);

  const loadCaseDetail = useCallback(async () => {
    if (!processInstanceKey) return;

    const response = await fetch(`${getBackendBaseUrl()}/api/compliance/cases/${processInstanceKey}`);
    if (!response.ok) return;

    const detail = await response.json();
    setLiveCase(prev => ({ ...(prev || {}), ...detail }));
    setLastRefreshedAt(Date.now());
  }, [processInstanceKey]);

  useEffect(() => {
    if (!processInstanceKey) return;

    loadCaseDetail().catch(() => {/* ignore background detail refresh errors */});
    const interval = setInterval(() => {
      loadCaseDetail().catch(() => {/* ignore background detail refresh errors */});
    }, 10_000);

    return () => clearInterval(interval);
  }, [loadCaseDetail, processInstanceKey]);

  const loadTasks = useCallback(async () => {
    if (!processInstanceKey) return [];

    const response = await fetch(`${getBackendBaseUrl()}/api/compliance/cases/${processInstanceKey}/tasks`);
    if (!response.ok) {
      let message = "Failed to load tasks";
      try {
        const body = await response.json();
        if (body?.message) message = body.message;
      } catch {
        // Ignore malformed error bodies.
      }
      throw new Error(message);
    }

    const data = await response.json();
    const nextTasks = data.tasks || [];
    setTasks(nextTasks);
    return nextTasks;
  }, [processInstanceKey]);

  useEffect(() => {
    if (!processInstanceKey) return;

    loadTasks()
      .then(() => setTaskError(""))
      .catch(error => {
        setTasks([]);
        setTaskError(error instanceof Error ? error.message : "Failed to load tasks");
      });

    const interval = setInterval(() => {
      loadTasks().catch(() => {/* silently ignore background refresh errors */});
    }, 15_000);

    return () => clearInterval(interval);
  }, [loadTasks, processInstanceKey]);

  useEffect(() => {
    if (!tasks?.length) {
      setSelectedTaskKey(null);
      return;
    }

    if (!tasks.some(task => task.userTaskKey === selectedTaskKey)) {
      setSelectedTaskKey(tasks[0].userTaskKey);
    }
  }, [selectedTaskKey, tasks]);

  const selectedTask = useMemo(() => tasks?.find(task => task.userTaskKey === selectedTaskKey) || null, [selectedTaskKey, tasks]);

  const runTaskRequest = useCallback(async (path, options, successMessage) => {
    const response = await fetch(`${getBackendBaseUrl()}${path}`, options);
    if (!response.ok) {
      let message = "Task action failed";
      try {
        const body = await response.json();
        if (body?.message) message = body.message;
      } catch {
        // Ignore malformed error bodies.
      }
      throw new Error(message);
    }

    setTaskInfo(successMessage);
    setTaskError("");
    await loadTasks();
  }, [loadTasks]);

  const handleClaimTask = useCallback(async (task) => {
    setBusyTaskKey(task.userTaskKey);
    try {
      await runTaskRequest(`/api/tasks/${task.userTaskKey}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignee: ACTIVE_COMPLIANCE_USER }),
      }, `Task \"${task.name || task.taskDefinitionId}\" assigned to ${ACTIVE_COMPLIANCE_USER}.`);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Failed to claim task");
    } finally {
      setBusyTaskKey("");
    }
  }, [runTaskRequest]);

  const handleReleaseTask = useCallback(async (task) => {
    setBusyTaskKey(task.userTaskKey);
    try {
      await runTaskRequest(`/api/tasks/${task.userTaskKey}/assignee`, {
        method: "DELETE",
      }, `Task \"${task.name || task.taskDefinitionId}\" released back to the queue.`);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Failed to release task");
    } finally {
      setBusyTaskKey("");
    }
  }, [runTaskRequest]);

  const handleCompleteTask = useCallback(async (task, variables) => {
    setBusyTaskKey(task.userTaskKey);
    try {
      await runTaskRequest(`/api/tasks/${task.userTaskKey}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variables }),
      }, `Task \"${task.name || task.taskDefinitionId}\" completed successfully.`);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Failed to complete task");
    } finally {
      setBusyTaskKey("");
    }
  }, [runTaskRequest]);

  const isBusiness = cView.persona === "business";
  const effectiveState = cView.complianceState || cView.state || (cView.processState === "COMPLETED" ? "RESOLVED" : "OPEN");
  const caseTypeLabel = String(cView.type || cView.requestType || cView.processDefinitionId || "Unknown").replace(/-/g, " ").replace(/\b\w/g, ch => ch.toUpperCase());
  const extractedCompanyInfo = parseMaybeJson(cView?.allVariables?.extractedCompanyInfo);
  const screeningBody = stripRequestMetadata(cView?.allVariables?.screeningResults);
  const pepBody = stripRequestMetadata(cView?.allVariables?.pepResults);
  const mediaBody = stripRequestMetadata(cView?.allVariables?.mediaResults);
  const responseAi = parseMaybeJson(cView?.allVariables?.responseAi);
  const liveVariableForms = [
    { key: "extractedCompanyInfo", title: "Company Information", fields: flattenJsonToFields(extractedCompanyInfo, "extractedCompanyInfo") },
    { key: "responseAi", title: "AI Assessment", fields: flattenJsonToFields(responseAi, "responseAi") },
    { key: "screeningResults", title: "Sanctions Screening", fields: flattenJsonToFields(screeningBody, "screeningResults[0].body") },
    { key: "pepResults", title: "PEP Screening", fields: flattenJsonToFields(pepBody, "pepResults[0].body") },
    { key: "mediaResults", title: "Adverse Media Screening", fields: flattenJsonToFields(mediaBody, "mediaResults[0].body") },
  ];
  const overviewFields = [
    { label: isBusiness ? "Company Name" : "Customer Name", value: cView.customerName },
    { label: "Customer ID", value: cView.customerId },
    { label: "Case Type", value: caseTypeLabel },
    { label: "Amount", value: cView.amount || "—" },
    { label: "Assigned To", value: cView.assignee || "Unassigned" },
    { label: "Created", value: new Date(cView.createdAt || cView.startDate || Date.now()).toLocaleDateString("fi-FI") },
  ];

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: T.textSecondary, cursor: "pointer", padding: 0, marginBottom: 20, fontSize: 13, fontFamily: T.font }}><I.ArrowLeft /> Back to cases</button>
    <p style={{ margin: "0 0 10px", fontSize: 11, color: T.textMuted }}>
      Last refreshed: {lastRefreshedAt ? new Date(lastRefreshedAt).toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—"}
    </p>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}><h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: 0 }}>{cView.caseId}</h1><RiskBadge level={cView.riskLevel} /><StateBadge state={effectiveState} /></div>
    <DCard style={{ padding: 20, marginBottom: 16 }}>
      <h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 14px", textTransform: "uppercase", letterSpacing: 0.6 }}>Case Overview</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px 24px" }}>
        {overviewFields.map(f => (
          <div key={f.label} style={{ display: "flex", flexDirection: "column", padding: "10px 12px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}` }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 4 }}>{f.label}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{f.value}</span>
          </div>
        ))}
      </div>
    </DCard>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
      <DCard style={{ padding: 22 }}><h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 14px" }}>Flag Reason</h3><p style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.65, margin: 0 }}>{cView.flagReason}</p></DCard>
      <DCard style={{ padding: 22 }}><h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 14px" }}>Recommended Actions</h3>{(cView.recommendedActions || []).map((a, i) => <div key={i} style={{ display: "flex", gap: 10, padding: "8px 12px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}`, marginBottom: 8 }}><span style={{ fontSize: 11, fontWeight: 700, color: T.accent, background: T.accentBg, borderRadius: 4, padding: "2px 7px", flexShrink: 0 }}>{i + 1}</span><span style={{ fontSize: 12, color: T.textSecondary }}>{a}</span></div>)}</DCard>
    </div>
    <DCard style={{ padding: 22, marginBottom: 16 }}>
      <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 14px" }}>Case Details</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}>
        {liveVariableForms.map((group) => (
          <div key={group.key} style={{ padding: "12px 14px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}` }}>
            <p style={{ margin: "0 0 10px", fontSize: 11, fontWeight: 700, color: T.textMuted }}>{group.title}</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
              {group.fields.map((field) => {
                const isLongText = field.value.length > 100 || field.value.includes("\n");
                const fieldLabel = inferCaseDetailFieldLabel(field.path, group.key);
                return (
                  <div key={`${group.key}:${field.path}`} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    <label style={{ fontSize: 10, fontWeight: 700, color: T.textMuted }}>{fieldLabel}</label>
                    {isLongText ? (
                      <textarea
                        readOnly
                        value={field.value}
                        rows={3}
                        style={{
                          width: "100%",
                          resize: "vertical",
                          background: T.surface,
                          color: T.text,
                          border: `1px solid ${T.borderLight}`,
                          borderRadius: T.radiusSm,
                          padding: "8px 10px",
                          fontSize: 12,
                          lineHeight: 1.45,
                          fontFamily: T.font,
                        }}
                      />
                    ) : (
                      <input
                        readOnly
                        value={field.value}
                        style={{
                          width: "100%",
                          background: T.surface,
                          color: T.text,
                          border: `1px solid ${T.borderLight}`,
                          borderRadius: T.radiusSm,
                          padding: "8px 10px",
                          fontSize: 12,
                          lineHeight: 1.4,
                          fontFamily: T.font,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </DCard>
    <DCard style={{ padding: 22 }}>
      <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>Audit Trail</h3>
      <div style={{ position: "relative" }}>
        <div style={{ position: "absolute", left: 15, top: 8, bottom: 8, width: 2, background: T.border }} />
        {(cView.auditTrail || []).map((e, i) => { const actor = String(e?.actor || "System"); const action = String(e?.action || "Step"); const detail = String(e?.detail || ""); const isHuman = actor !== "System" && !actor.includes("Engine"); return <div key={i} style={{ display: "flex", gap: 16, padding: "10px 0", position: "relative" }}><div style={{ width: 32, display: "flex", justifyContent: "center", flexShrink: 0, zIndex: 1 }}><div style={{ width: 10, height: 10, borderRadius: "50%", marginTop: 4, background: isHuman ? T.accent : T.textMuted, border: `2px solid ${T.surface}` }} /></div><div style={{ flex: 1 }}><div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}><span style={{ fontSize: 12, fontWeight: 700, color: isHuman ? T.accentLight : T.textSecondary }}>{actor}</span><span style={{ fontSize: 12, fontWeight: 600, color: T.text }}>{action}</span><span style={{ fontSize: 11, color: T.textMuted, marginLeft: "auto", fontFamily: T.mono }}>{e?.timestamp ? fmt(e.timestamp) : ""}</span></div><p style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.55, margin: 0, padding: "6px 10px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}` }}>{detail}</p></div></div>; })}
      </div>
    </DCard>
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, gap: 16 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0 }}>Camunda User Tasks</h3>
        <span style={{ fontSize: 11, color: T.textMuted }}>Current operator: {ACTIVE_COMPLIANCE_USER}</span>
      </div>

      {taskError && <DCard style={{ padding: "12px 16px", marginBottom: 12, border: `1px solid ${T.redBorder}` }}><p style={{ margin: 0, fontSize: 12, color: T.red }}>{taskError}</p></DCard>}
      {taskInfo && <DCard style={{ padding: "12px 16px", marginBottom: 12, border: `1px solid ${T.greenBorder}` }}><p style={{ margin: 0, fontSize: 12, color: T.green }}>{taskInfo}</p></DCard>}

      {tasks === null && processInstanceKey && <DCard style={{ padding: "18px 22px" }}><p style={{ fontSize: 12, color: T.textMuted, margin: 0 }}>Loading active tasks…</p></DCard>}

      {tasks?.length === 0 && <DCard style={{ padding: "18px 22px" }}><p style={{ fontSize: 12, color: T.textMuted, margin: 0 }}>No active Camunda user tasks are currently waiting on this case.</p></DCard>}

      {tasks?.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: 16 }}>
        <DCard style={{ padding: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {tasks.map(task => {
              const isSelected = task.userTaskKey === selectedTaskKey;
              const isAssignedToCurrentUser = task.assignee === ACTIVE_COMPLIANCE_USER;
              return <button key={task.userTaskKey} onClick={() => setSelectedTaskKey(task.userTaskKey)} style={{ textAlign: "left", padding: "14px 16px", background: isSelected ? T.accentBg : T.surfaceAlt, border: isSelected ? `1px solid ${T.accentBorder}` : `1px solid ${T.border}`, borderRadius: T.radiusSm, cursor: "pointer", color: T.text, fontFamily: T.font }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{task.name || task.taskDefinitionId || task.userTaskKey}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: T.amber, background: T.amberBg, border: `1px solid ${T.amberBorder}`, borderRadius: 4, padding: "2px 6px" }}>{task.state}</span>
                </div>
                <p style={{ margin: "0 0 6px", fontSize: 11, color: T.textSecondary }}>{task.formId || task.formKey || "No linked form"}</p>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 11, color: T.textMuted }}>
                  <span>{task.assignee || "Unassigned"}</span>
                  <span>{isAssignedToCurrentUser ? "Mine" : task.assignee ? "Claimed" : "Queue"}</span>
                </div>
              </button>;
            })}
          </div>
        </DCard>

        <ComplianceTaskWorkspace
          task={selectedTask}
          currentUser={ACTIVE_COMPLIANCE_USER}
          busyTaskKey={busyTaskKey}
          onClaim={handleClaimTask}
          onRelease={handleReleaseTask}
          onComplete={handleCompleteTask}
        />
      </div>}
    </div>
  </div>;
}

// ─── Compliance Shell ───
function CompliancePortal({ branding, displayMockData, onDisplayMockDataChange }) {
  const [page, setPage] = useState("dashboard");
  const [selectedCase, setSelectedCase] = useState(null);
  const [liveCases, setLiveCases] = useState(null);

  const filterEligibleLiveCases = useCallback((items) => {
    return (Array.isArray(items) ? items : []).filter((item) => {
      const processState = String(item?.processState || "");
      const isAllowedState = processState === "ACTIVE" || processState === "COMPLETED";
      if (!isAllowedState) return false;
      if (item?.hasIncident) return false;
      return true;
    });
  }, []);

  useEffect(() => {
    if (displayMockData) {
      setLiveCases([]);
      return;
    }

    fetch(`${getBackendBaseUrl()}/api/compliance/cases`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ size: 100 }) })
      .then(r => r.ok ? r.json() : Promise.reject(r))
      .then(data => setLiveCases(filterEligibleLiveCases(data.items || [])))
      .catch(() => setLiveCases([]));
  }, [displayMockData, filterEligibleLiveCases]);
  const cases = displayMockData ? MOCK_CASES : (liveCases || []);
  const nav = useCallback(p => { setPage(p); setSelectedCase(null); }, []);
  const select = useCallback(c => { setSelectedCase(c); setPage("detail"); }, []);

  return <div style={{ background: T.bg, minHeight: "100%", fontFamily: T.font, color: T.text }}>
    <header style={{ background: T.surface, borderBottom: `1px solid ${T.border}` }}>
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "0 28px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 48 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <BrandMark branding={branding} textColor={T.text} fontFamily={T.font} />
          <nav style={{ display: "flex", gap: 2 }}>
            {[{ key: "dashboard", label: "Dashboard", icon: <I.BarChart s={15} /> }, { key: "cases", label: "Cases", icon: <I.List s={15} /> }].map(({ key, label, icon }) => <button key={key} onClick={() => nav(key)} style={{ display: "flex", alignItems: "center", gap: 5, padding: "7px 14px", background: (page === key || (page === "detail" && key === "cases")) ? T.accentBg : "transparent", color: (page === key || (page === "detail" && key === "cases")) ? T.accentLight : T.textSecondary, border: (page === key || (page === "detail" && key === "cases")) ? `1px solid ${T.accentBorder}` : "1px solid transparent", borderRadius: T.radiusSm, cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: T.font }}>{icon}{label}</button>)}
          </nav>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.surfaceAlt }}>
            <span style={{ fontSize: 11, color: T.textMuted, fontWeight: 600 }}>Mock data</span>
            <button
              onClick={() => onDisplayMockDataChange(!displayMockData)}
              style={{
                width: 42,
                height: 24,
                borderRadius: 999,
                border: `1px solid ${displayMockData ? T.amber : T.borderLight}`,
                background: displayMockData ? T.amberBg : T.surface,
                position: "relative",
                cursor: "pointer",
                padding: 0,
              }}
              aria-label="Toggle compliance mock data"
            >
              <span style={{
                position: "absolute",
                top: 1,
                left: displayMockData ? 20 : 1,
                width: 20,
                height: 20,
                borderRadius: "50%",
                background: displayMockData ? T.amber : T.textMuted,
                transition: "left 0.2s ease",
              }} />
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", background: displayMockData ? T.amberBg : T.greenBg, borderRadius: 6, border: `1px solid ${displayMockData ? T.amberBorder : T.greenBorder}` }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: displayMockData ? T.amber : T.green, animation: "pulse 2s ease-in-out infinite" }} /><span style={{ fontSize: 11, fontWeight: 600, color: displayMockData ? T.amber : T.green }}>{displayMockData ? "Mock" : "Live"}</span></div>
          <span style={{ fontSize: 12, color: T.textSecondary }}>Kaisa Nieminen</span>
        </div>
      </div>
    </header>
    <main style={{ maxWidth: 1400, margin: "0 auto", padding: "24px 28px 64px" }}>
      {!displayMockData && liveCases !== null && liveCases.length === 0 && page !== "detail" && (
        <DCard style={{ padding: "12px 16px", marginBottom: 12, border: `1px solid ${T.amberBorder}` }}>
          <p style={{ margin: 0, fontSize: 12, color: T.amber }}>Live-only mode is enabled and no live compliance cases are currently available.</p>
        </DCard>
      )}
      {page === "detail" && selectedCase ? <ComplianceCaseDetail caseData={selectedCase} onBack={() => nav("cases")} /> : page === "cases" ? <ComplianceCases onSelect={select} cases={cases} /> : <ComplianceDashboardPage onNav={nav} onSelect={select} cases={cases} />}
    </main>
  </div>;
}

// ═══════════════════════════════════════════════════════════════════
//  SECTION 3: UNIFIED APP SHELL WITH MODE SWITCHER
// ═══════════════════════════════════════════════════════════════════

function AdminPortal({ branding, backendTarget, displayMockData, onBrandingChange, onBackendTargetChange, onDisplayMockDataChange, onReset }) {
  const [draft, setDraft] = useState(branding);
  const [draftFrontendUrl, setDraftFrontendUrl] = useState(formatFrontendUrlInput(backendTarget));
  const [applyError, setApplyError] = useState("");
  const [applyInfo, setApplyInfo] = useState("");
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(branding);
  }, [branding]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraftFrontendUrl(formatFrontendUrlInput(backendTarget));
  }, [backendTarget]);

  const set = (key) => (value) => setDraft((prev) => ({ ...prev, [key]: value }));
  const apply = async () => {
    setApplyError("");
    setApplyInfo("");
    setApplying(true);

    const nextBackendTarget = normalizeFrontendUrlInput(draftFrontendUrl);

    try {
      onBackendTargetChange(nextBackendTarget);
      onBrandingChange(draft);
      setApplyInfo(`Frontend target updated to ${formatFrontendUrlInput(nextBackendTarget)}.`);
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : "Failed to apply settings");
    } finally {
      setApplying(false);
    }
  };

  return <div style={{ maxWidth: 860, margin: "0 auto", padding: "34px 24px 64px", fontFamily: TOKENS.font }}>
    <h1 style={{ fontSize: 30, fontWeight: 800, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.5 }}>Admin</h1>
    <p style={{ fontSize: 14, color: TOKENS.textSecondary, margin: "0 0 24px" }}>Manage brand settings and backend connection for Customer Portal and Compliance Ops.</p>
    {applyError && <Banner type="error" onClose={() => setApplyError("")}>{applyError}</Banner>}
    {applyInfo && <Banner type="info" onClose={() => setApplyInfo("")}>{applyInfo}</Banner>}
    <Card style={{ marginBottom: 18 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 18px" }}>Branding</h2>
      <Input label="Company name" value={draft.companyName} onChange={set("companyName")} placeholder="Your company name" />
      <Input label="Title" value={draft.landingTitle} onChange={set("landingTitle")} placeholder="Welcome to OP Financial Group" hint="Shown on the new-customer landing page hero." />
      <Input label="Logo URL" value={draft.logoUrl} onChange={set("logoUrl")} placeholder="https://example.com/logo.png" hint="Any direct image link (PNG, JPG, SVG, WEBP)." />
      <div style={{ marginBottom: 20 }}>
        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 8 }}>Customer accent color</label>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <input type="color" value={draft.accentColor} onChange={(e) => set("accentColor")(e.target.value.toUpperCase())} style={{ width: 42, height: 32, border: `1px solid ${TOKENS.border}`, borderRadius: 6, background: TOKENS.white, padding: 2, cursor: "pointer" }} />
          <input type="text" value={draft.accentColor} onChange={(e) => set("accentColor")(e.target.value)} style={{ width: 130, padding: "8px 10px", border: `1px solid ${TOKENS.border}`, borderRadius: 8, fontFamily: TOKENS.fontMono, fontSize: 13 }} />
          <span style={{ fontSize: 12, color: TOKENS.textMuted }}>Used for customer buttons, highlights, and progress lines.</span>
        </div>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <Button onClick={apply} disabled={applying}>{applying ? "Applying..." : "Apply changes"}</Button>
        <Button variant="secondary" onClick={onReset}>Reset defaults</Button>
      </div>
    </Card>
    <Card style={{ marginBottom: 18 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 18px" }}>Frontend URL</h2>
      <Input label="Frontend URL" value={draftFrontendUrl} onChange={setDraftFrontendUrl} placeholder="localhost:3001" hint="Use host or host:port (for example localhost:3001 or api.example.com)." />
      <p style={{ fontSize: 12, color: TOKENS.textMuted, margin: 0 }}>
        Active frontend target: <span style={{ fontFamily: TOKENS.fontMono, color: TOKENS.dark }}>{formatFrontendUrlInput(normalizeFrontendUrlInput(draftFrontendUrl))}</span>
      </p>
    </Card>
    <Card style={{ marginBottom: 18 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 18px" }}>Compliance Data Source</h2>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 14px", border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusSm, background: TOKENS.white }}>
        <div>
          <p style={{ margin: "0 0 4px", fontSize: 13, fontWeight: 700, color: TOKENS.dark }}>Display mock data: {displayMockData ? "On" : "Off"}</p>
          <p style={{ margin: 0, fontSize: 12, color: TOKENS.textMuted }}>{displayMockData ? "On = mock-only dashboard" : "Off = live-only dashboard"}</p>
        </div>
        <button
          onClick={() => onDisplayMockDataChange(!displayMockData)}
          style={{
            width: 56,
            height: 30,
            borderRadius: 999,
            border: `1px solid ${displayMockData ? TOKENS.warning : TOKENS.border}`,
            background: displayMockData ? TOKENS.warningBg : TOKENS.bg,
            position: "relative",
            cursor: "pointer",
            padding: 0,
          }}
          aria-label="Toggle mock compliance data"
        >
          <span style={{
            position: "absolute",
            top: 2,
            left: displayMockData ? 28 : 2,
            width: 24,
            height: 24,
            borderRadius: "50%",
            background: displayMockData ? TOKENS.warning : TOKENS.textMuted,
            transition: "left 0.2s ease",
          }} />
        </button>
      </div>
    </Card>
    <Card>
      <h2 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 14px" }}>Preview</h2>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", border: `1px solid ${TOKENS.border}`, borderRadius: TOKENS.radiusSm, background: TOKENS.white }}>
        <BrandMark branding={sanitizeBranding(draft)} textColor={TOKENS.dark} fontFamily={TOKENS.font} />
        <Button>Primary action</Button>
      </div>
    </Card>
  </div>;
}

export default function UnifiedPortal() {
  const [mode, setMode] = useState("customer"); // "customer" | "compliance" | "admin"
  const [loggedIn, setLoggedIn] = useState(false);
  const [branding, setBranding] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_BRANDING;
    try {
      const raw = window.localStorage.getItem(BRANDING_STORAGE_KEY);
      return raw ? sanitizeBranding(JSON.parse(raw)) : DEFAULT_BRANDING;
    } catch { return DEFAULT_BRANDING; }
  });
  const [backendTarget, setBackendTarget] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_BACKEND_TARGET;
    try {
      const raw = window.localStorage.getItem(BACKEND_TARGET_STORAGE_KEY);
      if (raw) return sanitizeBackendTarget(JSON.parse(raw));
    } catch {
      // Fall through to runtime defaults.
    }
    const runtimeConfigured = parseBackendConnectionFromUrl(window.__BFF_URL__);
    return sanitizeBackendTarget(runtimeConfigured || DEFAULT_BACKEND_TARGET);
  });
  const [displayMockData, setDisplayMockData] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(COMPLIANCE_MOCK_DATA_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const customerPalette = useMemo(() => {
    const base = /^#[0-9a-fA-F]{6}$/.test(branding.accentColor) ? branding.accentColor.toUpperCase() : DEFAULT_BRANDING.accentColor;
    return { orange: base, orangeHover: adjustColor(base, -22), orangeLight: rgba(base, 0.12) };
  }, [branding.accentColor]);

  const compliancePalette = useMemo(() => {
    const base = customerPalette.orange;
    return { accent: base, accentLight: adjustColor(base, 36), accentBg: rgba(base, 0.15), accentBorder: rgba(base, 0.35) };
  }, [customerPalette.orange]);

  useEffect(() => {
    TOKENS.orange = customerPalette.orange;
    TOKENS.orangeHover = customerPalette.orangeHover;
    TOKENS.orangeLight = customerPalette.orangeLight;
    T.accent = compliancePalette.accent;
    T.accentLight = compliancePalette.accentLight;
    T.accentBg = compliancePalette.accentBg;
    T.accentBorder = compliancePalette.accentBorder;
  }, [customerPalette, compliancePalette]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(branding));
  }, [branding]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sanitized = sanitizeBackendTarget(backendTarget);
    window.localStorage.setItem(BACKEND_TARGET_STORAGE_KEY, JSON.stringify(sanitized));
    window.__BFF_URL__ = buildBackendBaseUrl(sanitized);
  }, [backendTarget]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(COMPLIANCE_MOCK_DATA_STORAGE_KEY, displayMockData ? "true" : "false");
  }, [displayMockData]);

  const onBrandingChange = useCallback((next) => { setBranding(sanitizeBranding(next)); }, []);
  const onBackendTargetChange = useCallback((next) => { setBackendTarget(sanitizeBackendTarget(next)); }, []);
  const resetBranding = useCallback(() => { setBranding(DEFAULT_BRANDING); }, []);
  const resetBackendTarget = useCallback(() => { setBackendTarget(DEFAULT_BACKEND_TARGET); }, []);
  const onDisplayMockDataChange = useCallback((next) => { setDisplayMockData(Boolean(next)); }, []);
  const resetAdminSettings = useCallback(() => {
    resetBranding();
    resetBackendTarget();
    setDisplayMockData(false);
  }, [resetBackendTarget, resetBranding]);

  if (!loggedIn) {
    return <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;0,9..40,800&family=IBM+Plex+Mono:wght@400;500;600&family=Outfit:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap');
        * { margin: 0; padding: 0; box-sizing: border-box; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
      `}</style>
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: `linear-gradient(160deg, ${TOKENS.navy} 0%, #001845 60%, ${TOKENS.dark} 100%)`, fontFamily: TOKENS.font, padding: 24 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: TOKENS.orange, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}><span style={{ color: TOKENS.white, fontWeight: 800, fontSize: 24 }}>{sanitizeBranding(branding).companyName.split(" ").slice(0, 2).map((p) => p[0] || "").join("").toUpperCase()}</span></div>
        <h1 style={{ color: TOKENS.white, fontSize: 28, fontWeight: 700, margin: "0 0 8px" }}>{sanitizeBranding(branding).companyName}</h1>
        <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 15, marginBottom: 32 }}>Unified Portal</p>
        <div style={{ background: TOKENS.white, borderRadius: TOKENS.radiusLg, padding: 40, width: "100%", maxWidth: 400 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, color: TOKENS.dark, margin: "0 0 24px" }}>Sign in</h2>
          <Input label="User ID" value="elina.virtanen" onChange={() => {}} />
          <Input label="Password" value="••••••••••" onChange={() => {}} type="password" />
          <Button style={{ width: "100%" }} size="lg" onClick={() => setLoggedIn(true)}>Sign in securely</Button>
        </div>
        <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 12, marginTop: 24 }}>Demo · Camunda 8 · Not connected to real banking</p>
      </div>
    </>;
  }

  return <>
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;0,9..40,800&family=IBM+Plex+Mono:wght@400;500;600&family=Outfit:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap');
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { background: ${mode === "compliance" ? T.bg : TOKENS.bg}; transition: background 0.3s; }
      @keyframes spin { to { transform: rotate(360deg); } }
      @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
      ::selection { background: ${mode === "compliance" ? T.accentBg : TOKENS.orangeLight}; }
      input::-webkit-outer-spin-button, input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      input[type=number] { -moz-appearance: textfield; }
      ::-webkit-scrollbar { width: 6px; }
      ::-webkit-scrollbar-track { background: ${mode === "compliance" ? T.bg : TOKENS.bg}; }
      ::-webkit-scrollbar-thumb { background: ${mode === "compliance" ? T.border : TOKENS.border}; border-radius: 3px; }
    `}</style>

    {/* ─── TOP-LEVEL MODE SWITCHER BAR ─── */}
    <div style={{
      background: mode === "compliance" ? T.surface : TOKENS.white,
      borderBottom: `1px solid ${mode === "compliance" ? T.border : TOKENS.border}`,
      position: "sticky", top: 0, zIndex: 200,
      transition: "background 0.3s, border-color 0.3s",
    }}>
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 44 }}>

        {/* Mode Switcher */}
        <div style={{
          display: "flex",
          background: mode === "compliance" ? T.surfaceAlt : TOKENS.bg,
          borderRadius: 10, padding: 3,
          border: `1px solid ${mode === "compliance" ? T.border : TOKENS.border}`,
          transition: "all 0.3s",
        }}>
          {[
            { key: "customer", label: "Customer Portal", icon: <I.Globe />, desc: "Banking services" },
            { key: "compliance", label: "Compliance Ops", icon: <I.Shield />, desc: "Internal review" },
            { key: "admin", label: "Admin", icon: <I.Layers />, desc: "Brand controls" },
          ].map(m => (
            <button key={m.key} onClick={() => setMode(m.key)} style={{
              display: "flex", alignItems: "center", gap: 7, padding: "7px 18px",
              background: mode === m.key
                ? (m.key === "compliance" ? T.accent : TOKENS.white)
                : "transparent",
              boxShadow: mode === m.key ? "0 1px 4px rgba(0,0,0,0.1)" : "none",
              color: mode === m.key
                ? (m.key === "compliance" ? T.white : TOKENS.dark)
                : (mode === "compliance" ? T.textMuted : TOKENS.textSecondary),
              border: "none", borderRadius: 8, cursor: "pointer",
              fontSize: 12, fontWeight: 600,
              fontFamily: m.key === "compliance" ? T.font : TOKENS.font,
              transition: "all 0.25s",
            }}>
              {m.icon}
              {m.label}
            </button>
          ))}
        </div>

        {/* Right — user info */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{
            fontSize: 11, fontWeight: 600,
            color: mode === "compliance" ? T.textMuted : TOKENS.textMuted,
            fontFamily: mode === "compliance" ? T.font : TOKENS.font,
          }}>
            {mode === "customer" ? "Customer view" : mode === "compliance" ? "Analyst view" : "Admin view"}
          </span>
          <div style={{
            width: 26, height: 26, borderRadius: "50%",
            background: mode === "customer" ? TOKENS.navy : mode === "compliance" ? T.accent : TOKENS.orange,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <span style={{ color: "#fff", fontSize: 10, fontWeight: 700 }}>
              {mode === "customer" ? "EV" : mode === "compliance" ? "KN" : "AD"}
            </span>
          </div>
        </div>
      </div>
    </div>

    {/* ─── PORTAL CONTENT ─── */}
    <div style={{ minHeight: "calc(100vh - 44px)", transition: "background 0.3s", background: mode === "compliance" ? T.bg : TOKENS.bg }}>
      {mode === "customer" ? <CustomerPortal branding={sanitizeBranding(branding)} /> : mode === "compliance" ? <CompliancePortal branding={sanitizeBranding(branding)} displayMockData={displayMockData} onDisplayMockDataChange={onDisplayMockDataChange} /> : <AdminPortal branding={sanitizeBranding(branding)} backendTarget={backendTarget} displayMockData={displayMockData} onBrandingChange={onBrandingChange} onBackendTargetChange={onBackendTargetChange} onDisplayMockDataChange={onDisplayMockDataChange} onReset={resetAdminSettings} />}
    </div>

    {/* ─── FOOTER ─── */}
    <footer style={{
      borderTop: `1px solid ${mode === "compliance" ? T.border : TOKENS.border}`,
      padding: "16px 24px", textAlign: "center", fontSize: 12,
      color: mode === "compliance" ? T.textMuted : TOKENS.textMuted,
      background: mode === "compliance" ? T.surface : TOKENS.white,
      fontFamily: mode === "compliance" ? T.font : TOKENS.font,
      transition: "all 0.3s",
    }}>
      {sanitizeBranding(branding).companyName} · {mode === "customer" ? "Customer Portal" : mode === "compliance" ? "Compliance Operations" : "Administration"} · Powered by Camunda 8 · Demo
    </footer>
  </>;
}
