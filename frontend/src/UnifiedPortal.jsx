import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts";

/*
 * ═══════════════════════════════════════════════════════════════════
 * OP FINANCIAL GROUP — UNIFIED PORTAL
 * Customer Banking Portal + Compliance Operations Dashboard
 * with a persistent mode switcher
 * ═══════════════════════════════════════════════════════════════════
 */

// ─── SHARED CONFIG ───
const BFF_URL = typeof window !== "undefined" && window.__BFF_URL__
  ? window.__BFF_URL__ : "http://localhost:3001";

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
  logoUrl: "",
  accentColor: "#FF6A13",
};

function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max);
}

function hexToRgb(hex) {
  const clean = String(hex || "").trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex({ r, g, b }) {
  return `#${[r, g, b].map((n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0")).join("")}`;
}

function adjustColor(hex, amount) {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return rgbToHex({
    r: rgb.r + amount,
    g: rgb.g + amount,
    b: rgb.b + amount,
  });
}

function rgba(hex, alpha) {
  const rgb = hexToRgb(hex);
  if (!rgb) return `rgba(255,106,19,${alpha})`;
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
}

function sanitizeBranding(input) {
  const safeName = String(input?.companyName || "").trim() || DEFAULT_BRANDING.companyName;
  const safeLogo = String(input?.logoUrl || "").trim();
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(String(input?.accentColor || ""))
    ? String(input.accentColor).toUpperCase()
    : DEFAULT_BRANDING.accentColor;

  return {
    companyName: safeName,
    logoUrl: safeLogo,
    accentColor: safeAccent,
  };
}

function BrandMark({ branding, textColor, size = 28, fontFamily }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = branding.companyName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "OP";

  return <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
    {branding.logoUrl && !imgFailed ? (
      <img
        src={branding.logoUrl}
        alt={`${branding.companyName} logo`}
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size, borderRadius: 7, objectFit: "cover", border: `1px solid ${TOKENS.border}` }}
      />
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
    customerId: "FI-100234567", name: "Elina Virtanen", greeting: "Hei, Elina",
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
    greeting: "Hei, Markus", email: "markus.korhonen@nordicsolutions.fi", phone: "+358 50 987 6543",
    address: "Aleksanterinkatu 52, 00100 Helsinki", vatId: "FI28765432", businessId: "2876543-2", language: "Finnish",
    accounts: [
      { id: "FI33 5000 0180 1234 56", name: "Yritystili", type: "Business Current Account", balance: "128 934,56", currency: "EUR" },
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
    const res = await fetch(`${BFF_URL}/api/process/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Session-Id": sessionStorage.getItem("op-session-id") || `sess_${Date.now()}`, "X-Device-Type": window.innerWidth < 768 ? "mobile" : "desktop" },
      body: JSON.stringify({ processId, persona: variables.persona, customerId: variables.customerId, formData: variables.formData }),
    });
    if (!res.ok) throw new Error("Process start failed");
    return res.json();
  },
  async searchRequests(customerId) {
    try {
      const res = await fetch(`${BFF_URL}/api/process/search`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId, size: 20 }) });
      if (!res.ok) return null;
      return res.json();
    } catch { return null; }
  },
  async uploadDocuments(files) {
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));
    const res = await fetch(`${BFF_URL}/api/documents/upload`, { method: "POST", body: formData });
    if (!res.ok) throw new Error(`Upload failed (${res.status})`);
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
function CustomerPortal({ branding }) {
  const [persona, setPersona] = useState("retail");
  const [page, setPage] = useState("home");
  const nav = useCallback(p => { setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }, []);
  const data = MOCK_DATA[persona];

  const renderPage = () => {
    switch (page) {
      case "home": return <CustomerHome persona={persona} onNavigate={nav} />;
      case "transfer": return <CustomerTransfer persona={persona} onNavigate={nav} />;
      case "loan": return <CustomerLoan persona={persona} onNavigate={nav} />;
      case "details": return <CustomerDetails persona={persona} onNavigate={nav} />;
      case "requests": return <CustomerRequests persona={persona} onNavigate={nav} />;
      default: return <CustomerHome persona={persona} onNavigate={nav} />;
    }
  };

  return <div style={{ background: TOKENS.bg, minHeight: "100%" }}>
    {/* Customer header */}
    <header style={{ background: TOKENS.white, borderBottom: `1px solid ${TOKENS.border}` }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 56 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <BrandMark branding={branding} textColor={TOKENS.dark} fontFamily={TOKENS.font} />
          <nav style={{ display: "flex", gap: 4 }}>
            {[{ key: "home", label: "Overview", icon: <I.Home /> }, { key: "requests", label: "Requests", icon: <I.Activity /> }].map(({ key, label, icon }) => <button key={key} onClick={() => nav(key)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", background: page === key ? TOKENS.orangeLight : "transparent", color: page === key ? TOKENS.orange : TOKENS.textSecondary, border: "none", borderRadius: TOKENS.radiusSm, cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: TOKENS.font }}>{icon}{label}</button>)}
          </nav>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "flex", background: TOKENS.bg, borderRadius: 8, padding: 3, border: `1px solid ${TOKENS.border}` }}>
            {["retail", "business"].map(p => <button key={p} onClick={() => setPersona(p)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", background: persona === p ? TOKENS.white : "transparent", boxShadow: persona === p ? "0 1px 3px rgba(0,0,0,0.08)" : "none", color: persona === p ? TOKENS.dark : TOKENS.textSecondary, border: "none", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: TOKENS.font }}>{p === "retail" ? <I.User /> : <I.Building />}{p === "retail" ? "Personal" : "Business"}</button>)}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4, color: TOKENS.success, fontSize: 11, fontWeight: 600 }}><I.Lock /><span>Secure</span></div>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: TOKENS.navy, display: "flex", alignItems: "center", justifyContent: "center" }}><span style={{ color: TOKENS.white, fontSize: 11, fontWeight: 700 }}>{persona === "retail" ? "EV" : "MK"}</span></div>
        </div>
      </div>
    </header>
    <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 64px" }}>{renderPage()}</main>
  </div>;
}

// ═══════════════════════════════════════════════════════════════════
//  SECTION 2: COMPLIANCE DASHBOARD (Dark theme)
//  (Compact version — dashboard + case list + case detail)
// ═══════════════════════════════════════════════════════════════════

const T = { bg: "#0B0E14", surface: "#12161F", surfaceHover: "#181D29", surfaceAlt: "#161B26", border: "#1E2533", borderLight: "#252D3D", text: "#E2E8F0", textSecondary: "#8B95A8", textMuted: "#556078", accent: "#3B82F6", accentLight: "#60A5FA", accentBg: "rgba(59,130,246,0.08)", accentBorder: "rgba(59,130,246,0.25)", red: "#EF4444", redBg: "rgba(239,68,68,0.08)", redBorder: "rgba(239,68,68,0.25)", amber: "#F59E0B", amberBg: "rgba(245,158,11,0.08)", amberBorder: "rgba(245,158,11,0.25)", green: "#10B981", greenBg: "rgba(16,185,129,0.08)", greenBorder: "rgba(16,185,129,0.25)", purple: "#8B5CF6", purpleBg: "rgba(139,92,246,0.08)", white: "#FFFFFF", radius: "8px", radiusSm: "6px", radiusLg: "12px", font: "'Outfit', -apple-system, sans-serif", mono: "'IBM Plex Mono', 'SF Mono', monospace" };

function RiskBadge({ level }) { const m = { HIGH: { bg: T.redBg, b: T.redBorder, c: T.red }, MEDIUM: { bg: T.amberBg, b: T.amberBorder, c: T.amber }, LOW: { bg: T.greenBg, b: T.greenBorder, c: T.green } }; const s = m[level] || m.LOW; return <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.c, border: `1px solid ${s.b}`, letterSpacing: 0.5, textTransform: "uppercase" }}>{level}</span>; }
function StateBadge({ state }) { const m = { OPEN: { bg: T.accentBg, b: T.accentBorder, c: T.accent }, IN_REVIEW: { bg: T.amberBg, b: T.amberBorder, c: T.amber }, ESCALATED: { bg: T.redBg, b: T.redBorder, c: T.red }, RESOLVED: { bg: T.greenBg, b: T.greenBorder, c: T.green } }; const s = m[state] || m.OPEN; return <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.c, border: `1px solid ${s.b}`, textTransform: "capitalize" }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: s.c }} />{state.replace("_", " ")}</span>; }
function DCard({ children, style }) { return <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusLg, ...style }}>{children}</div>; }

const MOCK_CASES = [
  { caseId: "COMP-2026-0089", type: "money-transfer", customerName: "Ari Mäkinen", customerId: "FI-100567890", persona: "retail", riskLevel: "HIGH", state: "OPEN", flagReason: "Transfer €49,500 exceeds threshold. Destination: Malta (high-risk). No prior history with beneficiary.", amount: "49 500 €", createdAt: "2026-04-15T08:12:00Z", assignee: null, recommendedActions: ["Verify source of funds", "Request proof of business relationship", "Cross-reference sanctions screening", "Contact customer for KYC"], auditTrail: [{ timestamp: "2026-04-15T08:12:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: amount threshold + high-risk jurisdiction" }, { timestamp: "2026-04-15T08:12:01Z", actor: "Risk Engine", action: "Risk assessment", detail: "Score: 87/100 — HIGH RISK" }, { timestamp: "2026-04-15T08:15:00Z", actor: "System", action: "Sanctions screening", detail: "No direct matches. 1 partial name match for review." }] },
  { caseId: "COMP-2026-0088", type: "loan-application", customerName: "Nordic Solutions Oy", customerId: "FI-BIZ-00456789", persona: "business", riskLevel: "MEDIUM", state: "IN_REVIEW", flagReason: "Financing €500,000. Company < 2 years old. Turnover discrepancy: declared €2.4M vs registry €1.8M.", amount: "500 000 €", createdAt: "2026-04-14T14:30:00Z", assignee: "Kaisa Nieminen", recommendedActions: ["Request verified financial statements", "Verify company registration via PRH", "Escalate turnover discrepancy", "Request business plan"], auditTrail: [{ timestamp: "2026-04-14T14:30:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: company age + turnover discrepancy" }, { timestamp: "2026-04-14T14:30:02Z", actor: "Risk Engine", action: "Risk assessment", detail: "Score: 62/100 — MEDIUM RISK" }, { timestamp: "2026-04-14T15:10:00Z", actor: "Kaisa Nieminen", action: "Case assigned", detail: "Assigned for manual review" }, { timestamp: "2026-04-14T16:45:00Z", actor: "Kaisa Nieminen", action: "Note added", detail: "Requested financial statements. Awaiting response." }] },
  { caseId: "COMP-2026-0087", type: "money-transfer", customerName: "Liisa Korhonen", customerId: "FI-100234999", persona: "retail", riskLevel: "HIGH", state: "ESCALATED", flagReason: "Multiple rapid transfers €28,000 in 48h to 4 beneficiaries. Structuring pattern. No prior history > €1,000.", amount: "28 000 €", createdAt: "2026-04-13T11:20:00Z", assignee: "Mikko Virtanen", recommendedActions: ["File SAR with Finnish FIU", "Freeze outgoing transfers", "Request customer interview", "Escalate to Head of Compliance"], auditTrail: [{ timestamp: "2026-04-13T11:20:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: structuring pattern" }, { timestamp: "2026-04-13T11:20:01Z", actor: "Risk Engine", action: "Risk assessment", detail: "Score: 94/100 — HIGH RISK" }, { timestamp: "2026-04-13T14:30:00Z", actor: "Mikko Virtanen", action: "Transfers frozen", detail: "Outgoing transfers suspended" }, { timestamp: "2026-04-14T09:15:00Z", actor: "Mikko Virtanen", action: "Escalated", detail: "Recommending SAR filing" }] },
  { caseId: "COMP-2026-0086", type: "customer-details-update", customerName: "Juhani Peltonen", customerId: "FI-100345678", persona: "retail", riskLevel: "LOW", state: "RESOLVED", flagReason: "Address change to P.O. Box. Automatic verification failed.", amount: null, createdAt: "2026-04-12T09:45:00Z", assignee: "Kaisa Nieminen", recommendedActions: ["Verify via postal letter", "Confirm identity"], auditTrail: [{ timestamp: "2026-04-12T09:45:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: P.O. Box + verification failure" }, { timestamp: "2026-04-14T08:01:00Z", actor: "System", action: "Resolved", detail: "Verification successful" }] },
];

const DASH_STATS = { byState: [{ state: "Open", count: 1, color: T.accent }, { state: "In Review", count: 2, color: T.amber }, { state: "Escalated", count: 1, color: T.red }, { state: "Resolved", count: 2, color: T.green }], byRisk: [{ risk: "High", count: 2, color: T.red }, { risk: "Medium", count: 2, color: T.amber }, { risk: "Low", count: 2, color: T.green }], trend: [{ week: "W11", cases: 3, resolved: 2 }, { week: "W12", cases: 5, resolved: 4 }, { week: "W13", cases: 4, resolved: 3 }, { week: "W14", cases: 7, resolved: 5 }, { week: "W15", cases: 6, resolved: 2 }] };

function ComplianceDashboardPage({ onNav, onSelect }) {
  const openCases = MOCK_CASES.filter(c => c.state !== "RESOLVED");
  const highCases = MOCK_CASES.filter(c => c.riskLevel === "HIGH" && c.state !== "RESOLVED");
  const CT = ({ active, payload, label }) => { if (!active || !payload?.length) return null; return <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: "10px 14px", fontSize: 12 }}><p style={{ color: T.text, fontWeight: 600, margin: "0 0 6px" }}>{label}</p>{payload.map((p, i) => <p key={i} style={{ color: p.color, margin: "2px 0" }}>{p.name}: {p.value}</p>)}</div>; };

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: "0 0 24px" }}>Compliance Dashboard</h1>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 24 }}>
      {[{ l: "In-Flight", v: openCases.length, c: T.accent }, { l: "High Risk", v: highCases.length, c: T.red }, { l: "In Review", v: MOCK_CASES.filter(c => c.state === "IN_REVIEW").length, c: T.amber }, { l: "Resolved", v: MOCK_CASES.filter(c => c.state === "RESOLVED").length, c: T.green }].map(s => <DCard key={s.l} style={{ padding: "20px 22px" }}><p style={{ fontSize: 12, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8, margin: 0 }}>{s.l}</p><p style={{ fontSize: 32, fontWeight: 700, color: s.c, margin: "8px 0 0", letterSpacing: -1 }}>{s.v}</p></DCard>)}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 24 }}>
      <DCard style={{ padding: "20px 22px" }}><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>By Status</h3><ResponsiveContainer width="100%" height={180}><BarChart data={DASH_STATS.byState} barSize={28}><CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} /><XAxis dataKey="state" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip content={<CT />} /><Bar dataKey="count" name="Cases" radius={[4,4,0,0]}>{DASH_STATS.byState.map((e,i) => <Cell key={i} fill={e.color} />)}</Bar></BarChart></ResponsiveContainer></DCard>
      <DCard style={{ padding: "20px 22px" }}><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>Risk Distribution</h3><div style={{ display: "flex", alignItems: "center", gap: 16 }}><ResponsiveContainer width="55%" height={180}><PieChart><Pie data={DASH_STATS.byRisk} innerRadius={45} outerRadius={72} paddingAngle={3} dataKey="count" nameKey="risk">{DASH_STATS.byRisk.map((e,i) => <Cell key={i} fill={e.color} stroke={T.surface} strokeWidth={2} />)}</Pie><Tooltip content={<CT />} /></PieChart></ResponsiveContainer><div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{DASH_STATS.byRisk.map(r => <div key={r.risk} style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: r.color }} /><span style={{ fontSize: 12, color: T.textSecondary }}>{r.risk}</span><span style={{ fontSize: 14, fontWeight: 700, color: T.text, marginLeft: "auto" }}>{r.count}</span></div>)}</div></div></DCard>
      <DCard style={{ padding: "20px 22px" }}><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>Weekly Trend</h3><ResponsiveContainer width="100%" height={180}><AreaChart data={DASH_STATS.trend}><defs><linearGradient id="gC" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={T.accent} stopOpacity={0.3} /><stop offset="100%" stopColor={T.accent} stopOpacity={0} /></linearGradient><linearGradient id="gR" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={T.green} stopOpacity={0.3} /><stop offset="100%" stopColor={T.green} stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} /><XAxis dataKey="week" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip content={<CT />} /><Area type="monotone" dataKey="cases" name="Opened" stroke={T.accent} fill="url(#gC)" strokeWidth={2} /><Area type="monotone" dataKey="resolved" name="Resolved" stroke={T.green} fill="url(#gR)" strokeWidth={2} /></AreaChart></ResponsiveContainer></DCard>
    </div>
    <DCard style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ padding: "16px 22px", borderBottom: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}><div style={{ display: "flex", alignItems: "center", gap: 8 }}><I.AlertTriangle s={16} /><h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: 0 }}>Priority Cases</h3></div><button onClick={() => onNav("cases")} style={{ padding: "5px 12px", borderRadius: 6, border: `1px solid ${T.border}`, background: T.surface, color: T.text, fontSize: 12, fontWeight: 600, fontFamily: T.font, cursor: "pointer" }}>View all</button></div>
      {highCases.map((c, i) => <div key={c.caseId} onClick={() => onSelect(c)} style={{ display: "grid", gridTemplateColumns: "120px 1fr 100px 100px 120px 30px", padding: "14px 22px", borderBottom: i < highCases.length - 1 ? `1px solid ${T.border}` : "none", alignItems: "center", cursor: "pointer", transition: "background 0.1s" }} onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover} onMouseLeave={e => e.currentTarget.style.background = "transparent"}><span style={{ fontSize: 12, fontWeight: 600, color: T.accentLight, fontFamily: T.mono }}>{c.caseId}</span><div><p style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: 0 }}>{c.customerName}</p><p style={{ fontSize: 11, color: T.textMuted, margin: "2px 0 0" }}>{c.type.replace(/-/g, " ")}</p></div><span style={{ fontSize: 12, fontWeight: 600, color: T.text, fontFamily: T.mono }}>{c.amount || "—"}</span><RiskBadge level={c.riskLevel} /><StateBadge state={c.state} /><span style={{ color: T.textMuted }}><I.ChevronRight /></span></div>)}
    </DCard>
  </div>;
}

function ComplianceCases({ onSelect }) {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const filtered = MOCK_CASES.filter(c => { if (filter !== "ALL" && c.state !== filter) return false; if (search && !c.customerName.toLowerCase().includes(search.toLowerCase()) && !c.caseId.toLowerCase().includes(search.toLowerCase())) return false; return true; });
  const FB = ({ label, value }) => <button onClick={() => setFilter(value)} style={{ padding: "5px 12px", borderRadius: 6, border: `1px solid ${filter === value ? T.accentBorder : T.border}`, background: filter === value ? T.accentBg : "transparent", color: filter === value ? T.accentLight : T.textSecondary, fontSize: 12, fontWeight: 600, fontFamily: T.font, cursor: "pointer" }}>{label}</button>;

  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: "0 0 24px" }}>Compliance Cases</h1>
    <DCard style={{ padding: "14px 20px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}`, flex: "0 0 220px" }}><I.Search /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search..." style={{ background: "transparent", border: "none", outline: "none", color: T.text, fontSize: 12, fontFamily: T.font, width: "100%" }} /></div>
        <div style={{ display: "flex", gap: 4 }}><FB label="All" value="ALL" /><FB label="Open" value="OPEN" /><FB label="In Review" value="IN_REVIEW" /><FB label="Escalated" value="ESCALATED" /><FB label="Resolved" value="RESOLVED" /></div>
      </div>
    </DCard>
    <DCard style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: "110px 1fr 100px 90px 110px 90px", padding: "12px 22px", background: T.surfaceAlt, borderBottom: `1px solid ${T.border}`, fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: 0.6 }}><span>Case</span><span>Customer</span><span>Amount</span><span>Risk</span><span>Status</span><span>Date</span></div>
      {filtered.map((c, i) => <div key={c.caseId} onClick={() => onSelect(c)} style={{ display: "grid", gridTemplateColumns: "110px 1fr 100px 90px 110px 90px", padding: "14px 22px", borderBottom: i < filtered.length - 1 ? `1px solid ${T.border}` : "none", alignItems: "center", cursor: "pointer" }} onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover} onMouseLeave={e => e.currentTarget.style.background = "transparent"}><span style={{ fontSize: 12, fontWeight: 600, color: T.accentLight, fontFamily: T.mono }}>{c.caseId}</span><div><p style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: 0 }}>{c.customerName}</p><p style={{ fontSize: 11, color: T.textMuted, margin: "2px 0 0" }}>{c.customerId}</p></div><span style={{ fontSize: 12, fontFamily: T.mono, color: T.text }}>{c.amount || "—"}</span><RiskBadge level={c.riskLevel} /><StateBadge state={c.state} /><span style={{ fontSize: 11, color: T.textMuted }}>{new Date(c.createdAt).toLocaleDateString("fi-FI")}</span></div>)}
    </DCard>
  </div>;
}

function ComplianceCaseDetail({ caseData: c, onBack }) {
  const fmt = ts => { const d = new Date(ts); return `${d.toLocaleDateString("fi-FI")} ${d.toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" })}`; };
  return <div style={{ animation: "fadeIn 0.3s ease" }}>
    <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: T.textSecondary, cursor: "pointer", padding: 0, marginBottom: 20, fontSize: 13, fontFamily: T.font }}><I.ArrowLeft /> Back to cases</button>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}><h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: 0 }}>{c.caseId}</h1><RiskBadge level={c.riskLevel} /><StateBadge state={c.state} /></div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
      <DCard style={{ padding: 22 }}><h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 14px" }}>Flag Reason</h3><p style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.65, margin: 0 }}>{c.flagReason}</p></DCard>
      <DCard style={{ padding: 22 }}><h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 14px" }}>Recommended Actions</h3>{c.recommendedActions.map((a, i) => <div key={i} style={{ display: "flex", gap: 10, padding: "8px 12px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}`, marginBottom: 8 }}><span style={{ fontSize: 11, fontWeight: 700, color: T.accent, background: T.accentBg, borderRadius: 4, padding: "2px 7px", flexShrink: 0 }}>{i + 1}</span><span style={{ fontSize: 12, color: T.textSecondary }}>{a}</span></div>)}</DCard>
    </div>
    <DCard style={{ padding: 22 }}>
      <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 18px" }}>Audit Trail</h3>
      <div style={{ position: "relative" }}>
        <div style={{ position: "absolute", left: 15, top: 8, bottom: 8, width: 2, background: T.border }} />
        {c.auditTrail.map((e, i) => { const isHuman = e.actor !== "System" && !e.actor.includes("Engine"); return <div key={i} style={{ display: "flex", gap: 16, padding: "10px 0", position: "relative" }}><div style={{ width: 32, display: "flex", justifyContent: "center", flexShrink: 0, zIndex: 1 }}><div style={{ width: 10, height: 10, borderRadius: "50%", marginTop: 4, background: isHuman ? T.accent : T.textMuted, border: `2px solid ${T.surface}` }} /></div><div style={{ flex: 1 }}><div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}><span style={{ fontSize: 12, fontWeight: 700, color: isHuman ? T.accentLight : T.textSecondary }}>{e.actor}</span><span style={{ fontSize: 12, fontWeight: 600, color: T.text }}>{e.action}</span><span style={{ fontSize: 11, color: T.textMuted, marginLeft: "auto", fontFamily: T.mono }}>{fmt(e.timestamp)}</span></div><p style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.55, margin: 0, padding: "6px 10px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}` }}>{e.detail}</p></div></div>; })}
      </div>
    </DCard>
  </div>;
}

// ─── Compliance Shell ───
function CompliancePortal({ branding }) {
  const [page, setPage] = useState("dashboard");
  const [selectedCase, setSelectedCase] = useState(null);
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
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px", background: T.greenBg, borderRadius: 6, border: `1px solid ${T.greenBorder}` }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: T.green, animation: "pulse 2s ease-in-out infinite" }} /><span style={{ fontSize: 11, fontWeight: 600, color: T.green }}>Live</span></div>
          <span style={{ fontSize: 12, color: T.textSecondary }}>Kaisa Nieminen</span>
        </div>
      </div>
    </header>
    <main style={{ maxWidth: 1400, margin: "0 auto", padding: "24px 28px 64px" }}>
      {page === "detail" && selectedCase ? <ComplianceCaseDetail caseData={selectedCase} onBack={() => nav("cases")} /> : page === "cases" ? <ComplianceCases onSelect={select} /> : <ComplianceDashboardPage onNav={nav} onSelect={select} />}
    </main>
  </div>;
}

function AdminPortal({ branding, onBrandingChange, onReset }) {
  const [draft, setDraft] = useState(branding);

  useEffect(() => {
    setDraft(branding);
  }, [branding]);

  const set = (key) => (value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const apply = () => {
    onBrandingChange(draft);
  };

  return <div style={{ maxWidth: 860, margin: "0 auto", padding: "34px 24px 64px", fontFamily: TOKENS.font }}>
    <h1 style={{ fontSize: 30, fontWeight: 800, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.5 }}>Admin</h1>
    <p style={{ fontSize: 14, color: TOKENS.textSecondary, margin: "0 0 24px" }}>Manage brand settings for Customer Portal and Compliance Ops.</p>

    <Card style={{ marginBottom: 18 }}>
      <h2 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 18px" }}>Branding</h2>
      <Input label="Company name" value={draft.companyName} onChange={set("companyName")} placeholder="Your company name" />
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
        <Button onClick={apply}>Apply changes</Button>
        <Button variant="secondary" onClick={onReset}>Reset defaults</Button>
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

// ═══════════════════════════════════════════════════════════════════
//  SECTION 3: UNIFIED APP SHELL WITH MODE SWITCHER
// ═══════════════════════════════════════════════════════════════════

export default function UnifiedPortal() {
  const [mode, setMode] = useState("customer"); // "customer" | "compliance" | "admin"
  const [loggedIn, setLoggedIn] = useState(false);
  const [branding, setBranding] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_BRANDING;
    try {
      const raw = window.localStorage.getItem(BRANDING_STORAGE_KEY);
      return raw ? sanitizeBranding(JSON.parse(raw)) : DEFAULT_BRANDING;
    } catch {
      return DEFAULT_BRANDING;
    }
  });

  const customerPalette = useMemo(() => {
    const base = /^#[0-9a-fA-F]{6}$/.test(branding.accentColor) ? branding.accentColor.toUpperCase() : DEFAULT_BRANDING.accentColor;
    return {
      orange: base,
      orangeHover: adjustColor(base, -22),
      orangeLight: rgba(base, 0.12),
    };
  }, [branding.accentColor]);

  const compliancePalette = useMemo(() => {
    const base = customerPalette.orange;
    return {
      accent: base,
      accentLight: adjustColor(base, 36),
      accentBg: rgba(base, 0.15),
      accentBorder: rgba(base, 0.35),
    };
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

  const onBrandingChange = useCallback((next) => {
    setBranding(sanitizeBranding(next));
  }, []);

  const resetBranding = useCallback(() => {
    setBranding(DEFAULT_BRANDING);
  }, []);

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
      {mode === "customer" ? <CustomerPortal branding={sanitizeBranding(branding)} /> : mode === "compliance" ? <CompliancePortal branding={sanitizeBranding(branding)} /> : <AdminPortal branding={sanitizeBranding(branding)} onBrandingChange={onBrandingChange} onReset={resetBranding} />}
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
