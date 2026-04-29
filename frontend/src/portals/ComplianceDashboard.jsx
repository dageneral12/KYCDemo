import { useState, useEffect, useCallback, useMemo } from "react";
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from "recharts";
import { api } from "../lib/api-client.ts";

// ═══════════════════════════════════════════════════════════════
// DESIGN TOKENS — Dark ops-grade compliance aesthetic
// ═══════════════════════════════════════════════════════════════
const T = {
  bg: "#0B0E14",
  surface: "#12161F",
  surfaceHover: "#181D29",
  surfaceAlt: "#161B26",
  border: "#1E2533",
  borderLight: "#252D3D",
  text: "#E2E8F0",
  textSecondary: "#8B95A8",
  textMuted: "#556078",
  accent: "#3B82F6",
  accentLight: "#60A5FA",
  accentBg: "rgba(59,130,246,0.08)",
  accentBorder: "rgba(59,130,246,0.25)",
  red: "#EF4444",
  redBg: "rgba(239,68,68,0.08)",
  redBorder: "rgba(239,68,68,0.25)",
  redLight: "#FCA5A5",
  amber: "#F59E0B",
  amberBg: "rgba(245,158,11,0.08)",
  amberBorder: "rgba(245,158,11,0.25)",
  amberLight: "#FCD34D",
  green: "#10B981",
  greenBg: "rgba(16,185,129,0.08)",
  greenBorder: "rgba(16,185,129,0.25)",
  greenLight: "#6EE7B7",
  purple: "#8B5CF6",
  purpleBg: "rgba(139,92,246,0.08)",
  white: "#FFFFFF",
  radius: "8px",
  radiusSm: "6px",
  radiusLg: "12px",
  shadow: "0 1px 3px rgba(0,0,0,0.3)",
  font: "'Outfit', -apple-system, sans-serif",
  mono: "'IBM Plex Mono', 'SF Mono', monospace",
};

// ═══════════════════════════════════════════════════════════════
// BFF API CLIENT
// ═══════════════════════════════════════════════════════════════
const BFF_URL = typeof window !== "undefined" && window.__BFF_URL__
  ? window.__BFF_URL__ : "http://localhost:3001";

const api = {
  async fetch(path, options = {}) {
    try {
      const res = await globalThis.fetch(`${BFF_URL}${path}`, {
        ...options,
        headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      });
      if (!res.ok) throw new Error(`${res.status}`);
      if (res.status === 204) return null;
      return res.json();
    } catch {
      return null; // Graceful fallback to mock data
    }
  },
  searchProcessInstances: (body) => api.fetch("/api/compliance/cases", { method: "POST", body: JSON.stringify(body) }),
  getCase: (key) => api.fetch(`/api/compliance/cases/${key}`),
  getCaseHistory: (key) => api.fetch(`/api/compliance/cases/${key}/history`),
  searchTasks: (body) => api.fetch("/api/tasks/search", { method: "POST", body: JSON.stringify(body) }),
  completeTask: (key, vars) => api.fetch(`/api/tasks/${key}/complete`, { method: "POST", body: JSON.stringify({ variables: vars }) }),
  getDashboardStats: () => api.fetch("/api/compliance/dashboard"),
};

// ═══════════════════════════════════════════════════════════════
// MOCK DATA — Realistic compliance case data
// ═══════════════════════════════════════════════════════════════
const RISK_LEVELS = { HIGH: "HIGH", MEDIUM: "MEDIUM", LOW: "LOW" };
const CASE_STATES = { OPEN: "OPEN", IN_REVIEW: "IN_REVIEW", ESCALATED: "ESCALATED", RESOLVED: "RESOLVED", REJECTED: "REJECTED" };

// Map Camunda process status values to dashboard display states
const PROCESS_STATUS_MAP = {
  "SUBMITTED": { displayState: "OPEN", displayLabel: "Submitted" },
  "COMPANY_IN_REVIEW": { displayState: "IN_REVIEW", displayLabel: "Company In Review" },
  "OFFICERS_IN_REVIEW": { displayState: "IN_REVIEW", displayLabel: "Officers In Review" },
  "ADDITIONAL_CHECKS": { displayState: "ESCALATED", displayLabel: "Additional Checks Required" },
  "APPROVED": { displayState: "RESOLVED", displayLabel: "Approved" },
  "REJECTED": { displayState: "REJECTED", displayLabel: "Rejected" },
  "WELCOME_PACK_SENT": { displayState: "RESOLVED", displayLabel: "Welcome Pack Sent" },
};

const MOCK_CASES = [
  {
    caseId: "COMP-2026-0089",
    processInstanceKey: "4503599632829662",
    type: "money-transfer",
    customerName: "Ari Mäkinen",
    customerId: "FI-100567890",
    persona: "retail",
    riskLevel: "HIGH",
    state: "OPEN",
    flagReason: "Transfer amount €49,500 exceeds threshold for retail accounts. Destination account in high-risk jurisdiction (Malta). No prior transaction history with beneficiary.",
    amount: "49 500,00 €",
    createdAt: "2026-04-15T08:12:00Z",
    assignee: null,
    recommendedActions: [
      "Verify source of funds documentation",
      "Request proof of business relationship with beneficiary",
      "Cross-reference with sanctions screening results",
      "Contact customer for additional KYC information",
    ],
    auditTrail: [
      { timestamp: "2026-04-15T08:12:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: amount threshold breach + high-risk jurisdiction" },
      { timestamp: "2026-04-15T08:12:01Z", actor: "Risk Engine v3.2", action: "Risk assessment", detail: "Score: 87/100 — HIGH RISK. Factors: amount (35pts), jurisdiction (30pts), no prior history (22pts)" },
      { timestamp: "2026-04-15T08:15:00Z", actor: "System", action: "Sanctions screening", detail: "No direct matches found. 1 partial name match flagged for manual review." },
      { timestamp: "2026-04-15T08:15:02Z", actor: "System", action: "PEP screening", detail: "No politically exposed person matches found." },
    ],
  },
  {
    caseId: "COMP-2026-0088",
    processInstanceKey: "4503599632829555",
    type: "loan-application",
    customerName: "Nordic Solutions Oy",
    customerId: "FI-BIZ-00456789",
    persona: "business",
    riskLevel: "MEDIUM",
    state: "IN_REVIEW",
    flagReason: "Business financing request of €500,000 flagged. Company incorporated less than 2 years ago. Turnover inconsistency detected between declared (€2.4M) and financial registry (€1.8M).",
    amount: "500 000 €",
    createdAt: "2026-04-14T14:30:00Z",
    assignee: "Kaisa Nieminen",
    recommendedActions: [
      "Request verified financial statements (last 2 fiscal years)",
      "Verify company registration and beneficial ownership via PRH",
      "Escalate turnover discrepancy to financial analysis team",
      "Request business plan and loan utilization breakdown",
    ],
    auditTrail: [
      { timestamp: "2026-04-14T14:30:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: company age + turnover discrepancy" },
      { timestamp: "2026-04-14T14:30:02Z", actor: "Risk Engine v3.2", action: "Risk assessment", detail: "Score: 62/100 — MEDIUM RISK. Factors: company age (25pts), turnover mismatch (22pts), amount (15pts)" },
      { timestamp: "2026-04-14T14:35:00Z", actor: "System", action: "Company registry check", detail: "Nordic Solutions Oy — Registered: 2024-08-15. Business ID: 2876543-2. Status: Active." },
      { timestamp: "2026-04-14T14:36:00Z", actor: "System", action: "Beneficial ownership", detail: "UBO: Markus Korhonen (100%). No adverse media findings." },
      { timestamp: "2026-04-14T15:10:00Z", actor: "Kaisa Nieminen", action: "Case assigned", detail: "Assigned for manual review" },
      { timestamp: "2026-04-14T16:45:00Z", actor: "Kaisa Nieminen", action: "Note added", detail: "Requested financial statements from customer via secure message. Awaiting response." },
    ],
  },
  {
    caseId: "COMP-2026-0087",
    processInstanceKey: "4503599632829444",
    type: "money-transfer",
    customerName: "Liisa Korhonen",
    customerId: "FI-100234999",
    persona: "retail",
    riskLevel: "HIGH",
    state: "ESCALATED",
    flagReason: "Multiple rapid transfers totaling €28,000 within 48 hours to 4 different beneficiaries. Pattern consistent with structuring. Customer has no prior transfer history exceeding €1,000.",
    amount: "28 000,00 €",
    createdAt: "2026-04-13T11:20:00Z",
    assignee: "Mikko Virtanen",
    recommendedActions: [
      "File suspicious activity report (SAR) with Finnish FIU",
      "Freeze outgoing transfers pending investigation",
      "Request face-to-face customer interview",
      "Escalate to Head of Compliance for final decision",
    ],
    auditTrail: [
      { timestamp: "2026-04-13T11:20:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: structuring pattern detected" },
      { timestamp: "2026-04-13T11:20:01Z", actor: "Risk Engine v3.2", action: "Risk assessment", detail: "Score: 94/100 — HIGH RISK. Factors: structuring pattern (45pts), velocity (30pts), behavioral anomaly (19pts)" },
      { timestamp: "2026-04-13T11:25:00Z", actor: "System", action: "Transaction analysis", detail: "4 transfers in 48h: €7,000 + €6,500 + €8,000 + €6,500 to separate IBANs (all DE-prefixed)" },
      { timestamp: "2026-04-13T12:00:00Z", actor: "Mikko Virtanen", action: "Case assigned", detail: "Priority assignment — structuring alert" },
      { timestamp: "2026-04-13T14:30:00Z", actor: "Mikko Virtanen", action: "Outgoing transfers frozen", detail: "Account FI21 5000 0120 9876 54 — outgoing transfers suspended pending review" },
      { timestamp: "2026-04-14T09:15:00Z", actor: "Mikko Virtanen", action: "Escalated", detail: "Escalated to Head of Compliance. Recommending SAR filing." },
      { timestamp: "2026-04-14T11:00:00Z", actor: "Päivi Laaksonen", action: "Review note", detail: "Approved SAR preparation. Maintain transfer freeze. Schedule customer contact." },
    ],
  },
  {
    caseId: "COMP-2026-0086",
    processInstanceKey: "4503599632829333",
    type: "customer-details-update",
    customerName: "Juhani Peltonen",
    customerId: "FI-100345678",
    persona: "retail",
    riskLevel: "LOW",
    state: "RESOLVED",
    flagReason: "Address change to a P.O. Box. Customer previously used a residential address. Automatic verification failed for the new address.",
    amount: null,
    createdAt: "2026-04-12T09:45:00Z",
    assignee: "Kaisa Nieminen",
    recommendedActions: [
      "Verify new address via postal verification letter",
      "Confirm identity via strong authentication",
    ],
    auditTrail: [
      { timestamp: "2026-04-12T09:45:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: P.O. Box address + verification failure" },
      { timestamp: "2026-04-12T09:45:01Z", actor: "Risk Engine v3.2", action: "Risk assessment", detail: "Score: 28/100 — LOW RISK. Factors: address type (18pts), verification fail (10pts)" },
      { timestamp: "2026-04-12T10:30:00Z", actor: "Kaisa Nieminen", action: "Case assigned", detail: "Routine review" },
      { timestamp: "2026-04-12T11:15:00Z", actor: "Kaisa Nieminen", action: "Verification sent", detail: "Postal verification letter sent to new address." },
      { timestamp: "2026-04-14T08:00:00Z", actor: "System", action: "Verification confirmed", detail: "Customer confirmed via return code. Address update approved." },
      { timestamp: "2026-04-14T08:01:00Z", actor: "System", action: "Case resolved", detail: "Automatically resolved — verification successful" },
    ],
  },
  {
    caseId: "COMP-2026-0085",
    processInstanceKey: "4503599632829222",
    type: "money-transfer",
    customerName: "Tekniikka Partners Oy",
    customerId: "FI-BIZ-00789012",
    persona: "business",
    riskLevel: "MEDIUM",
    state: "IN_REVIEW",
    flagReason: "International transfer of €125,000 to a new beneficiary in UAE. First transaction to this jurisdiction from this account. Approved by internal signatory.",
    amount: "125 000 €",
    createdAt: "2026-04-14T16:20:00Z",
    assignee: "Mikko Virtanen",
    recommendedActions: [
      "Verify trade documentation for the transaction",
      "Confirm beneficiary identity and business relationship",
      "Enhanced due diligence on UAE counterparty",
      "Verify internal approval chain is complete",
    ],
    auditTrail: [
      { timestamp: "2026-04-14T16:20:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: new jurisdiction + high amount" },
      { timestamp: "2026-04-14T16:20:01Z", actor: "Risk Engine v3.2", action: "Risk assessment", detail: "Score: 55/100 — MEDIUM RISK. Factors: new jurisdiction (25pts), amount (20pts), first-time beneficiary (10pts)" },
      { timestamp: "2026-04-14T16:25:00Z", actor: "System", action: "Sanctions screening", detail: "No matches found for beneficiary entity." },
      { timestamp: "2026-04-15T09:00:00Z", actor: "Mikko Virtanen", action: "Case assigned", detail: "Assigned for EDD review" },
    ],
  },
  {
    caseId: "COMP-2026-0084",
    processInstanceKey: "4503599632829111",
    type: "loan-application",
    customerName: "Henrik Lund",
    customerId: "FI-100456123",
    persona: "retail",
    riskLevel: "LOW",
    state: "RESOLVED",
    flagReason: "Loan amount of €45,000 flagged. Applicant income-to-debt ratio marginally above threshold (42%).",
    amount: "45 000 €",
    createdAt: "2026-04-11T13:00:00Z",
    assignee: "Kaisa Nieminen",
    recommendedActions: [
      "Review detailed income verification",
      "Check existing loan obligations",
    ],
    auditTrail: [
      { timestamp: "2026-04-11T13:00:00Z", actor: "System", action: "Case created", detail: "Auto-flagged: debt ratio above 40% threshold" },
      { timestamp: "2026-04-11T13:00:01Z", actor: "Risk Engine v3.2", action: "Risk assessment", detail: "Score: 22/100 — LOW RISK. Factors: debt ratio (22pts)" },
      { timestamp: "2026-04-11T14:00:00Z", actor: "Kaisa Nieminen", action: "Case assigned", detail: "Standard review" },
      { timestamp: "2026-04-11T15:30:00Z", actor: "Kaisa Nieminen", action: "Income verified", detail: "Employer confirmed salary. Debt ratio acceptable with existing repayment schedule." },
      { timestamp: "2026-04-11T15:31:00Z", actor: "Kaisa Nieminen", action: "Case resolved", detail: "Approved — risk within acceptable parameters" },
    ],
  },
];

const DASHBOARD_STATS = {
  totalOpen: 4,
  highRisk: 2,
  mediumRisk: 2,
  lowRisk: 0,
  resolved: 2,
  escalated: 1,
  avgResolutionHours: 26.4,
  casesThisWeek: 6,
  byDay: [
    { day: "Mon", opened: 1, resolved: 0 },
    { day: "Tue", opened: 1, resolved: 1 },
    { day: "Wed", opened: 0, resolved: 1 },
    { day: "Thu", opened: 2, resolved: 0 },
    { day: "Fri", opened: 2, resolved: 0 },
  ],
  byType: [
    { type: "Money Transfer", count: 3 },
    { type: "Loan Application", count: 2 },
    { type: "Detail Change", count: 1 },
  ],
  byRisk: [
    { risk: "High", count: 2, color: T.red },
    { risk: "Medium", count: 2, color: T.amber },
    { risk: "Low", count: 2, color: T.green },
  ],
  byState: [
    { state: "Open", count: 1, color: T.accent },
    { state: "In Review", count: 2, color: T.amber },
    { state: "Escalated", count: 1, color: T.red },
    { state: "Resolved", count: 2, color: T.green },
  ],
  trend: [
    { week: "W11", cases: 3, resolved: 2 },
    { week: "W12", cases: 5, resolved: 4 },
    { week: "W13", cases: 4, resolved: 3 },
    { week: "W14", cases: 7, resolved: 5 },
    { week: "W15", cases: 6, resolved: 2 },
  ],
};

// ═══════════════════════════════════════════════════════════════
// ICONS
// ═══════════════════════════════════════════════════════════════
const Icons = {
  Shield: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>,
  AlertTriangle: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
  Activity: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>,
  Check: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>,
  Clock: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>,
  ArrowLeft: () => <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>,
  ChevronRight: () => <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>,
  User: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  FileText: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
  Search: () => <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>,
  XCircle: () => <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>,
  BarChart: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="20" x2="12" y2="10"/><line x1="18" y1="20" x2="18" y2="4"/><line x1="6" y1="20" x2="6" y2="16"/></svg>,
  List: (p) => <svg width={p?.s||18} height={p?.s||18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
  ArrowUp: () => <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>,
};

// ═══════════════════════════════════════════════════════════════
// COMPONENTS
// ═══════════════════════════════════════════════════════════════

function RiskBadge({ level }) {
  const map = {
    HIGH: { bg: T.redBg, border: T.redBorder, color: T.red, icon: <Icons.AlertTriangle s={13}/> },
    MEDIUM: { bg: T.amberBg, border: T.amberBorder, color: T.amber, icon: <Icons.Clock s={13}/> },
    LOW: { bg: T.greenBg, border: T.greenBorder, color: T.green, icon: <Icons.Check s={13}/> },
  };
  const s = map[level] || map.LOW;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.color, border: `1px solid ${s.border}`, letterSpacing: 0.5, textTransform: "uppercase" }}>
      {s.icon} {level}
    </span>
  );
}

function StateBadge({ state, processStatus }) {
  // Support both old state field and new processStatus from Camunda
  const mappedStatus = processStatus ? PROCESS_STATUS_MAP[processStatus]?.displayState : state;
  const displayLabel = processStatus ? PROCESS_STATUS_MAP[processStatus]?.displayLabel : state;
  
  const map = {
    OPEN: { bg: T.accentBg, border: T.accentBorder, color: T.accent },
    IN_REVIEW: { bg: T.amberBg, border: T.amberBorder, color: T.amber },
    ESCALATED: { bg: T.redBg, border: T.redBorder, color: T.red },
    RESOLVED: { bg: T.greenBg, border: T.greenBorder, color: T.green },
    REJECTED: { bg: T.redBg, border: T.redBorder, color: T.redLight },
  };
  const s = map[mappedStatus] || map.OPEN;
  const label = displayLabel?.replace("_", " ") || state?.replace("_", " ");
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: s.bg, color: s.color, border: `1px solid ${s.border}`, letterSpacing: 0.3, textTransform: "capitalize" }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.color }} />
      {label}
    </span>
  );
}

function Card({ children, style }) {
  return (
    <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusLg, ...style }}>
      {children}
    </div>
  );
}

function StatCard({ label, value, icon, color, sub }) {
  return (
    <Card style={{ padding: "20px 22px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <p style={{ fontSize: 12, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8, margin: 0 }}>{label}</p>
          <p style={{ fontSize: 32, fontWeight: 700, color: color || T.text, margin: "8px 0 0", letterSpacing: -1, lineHeight: 1 }}>{value}</p>
          {sub && <p style={{ fontSize: 12, color: T.textSecondary, margin: "6px 0 0" }}>{sub}</p>}
        </div>
        <div style={{ width: 38, height: 38, borderRadius: T.radiusSm, background: color ? `${color}12` : T.surfaceAlt, display: "flex", alignItems: "center", justifyContent: "center", color: color || T.textSecondary }}>
          {icon}
        </div>
      </div>
    </Card>
  );
}
      {/* User tasks */}
      {tasks.length > 0 && (
        <Card style={{ padding: 22, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: T.accentBg, display: "flex", alignItems: "center", justifyContent: "center", color: T.accent }}>
              <Icons.Check s={15}/>
            </div>
            <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0 }}>Active Tasks</h3>
            <span style={{ fontSize: 11, color: T.textMuted, fontWeight: 600, marginLeft: 4 }}>{tasks.length} task{tasks.length !== 1 ? "s" : ""}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {tasks.map((task) => (
              <div key={task.userTaskKey} style={{ padding: 12, background: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: T.radiusSm }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
                    <div style={{ width: 24, height: 24, borderRadius: 4, background: task.state === "CREATED" ? T.amberBg : T.greenBg, display: "flex", alignItems: "center", justifyContent: "center", color: task.state === "CREATED" ? T.amber : T.green, fontSize: 11, fontWeight: 600 }}>
                      {task.state === "CREATED" ? "!" : "✓"}
                    </div>
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: "0 0 2px" }}>{task.elementId}</p>
                      <p style={{ fontSize: 11, color: T.textMuted, margin: 0 }}>
                        State: {task.state} · Created: {formatTime(task.creationTime)}
                      </p>
                    </div>
                  </div>
                  {task.assignee && (
                    <span style={{ fontSize: 11, color: T.textSecondary, background: T.surfaceAlt, borderRadius: 4, padding: "4px 8px", border: `1px solid ${T.border}` }}>
                      {task.assignee}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
function Btn({ children, variant = "default", onClick, style, small }) {
      {/* Audit trail */}
  const [h, setH] = useState(false);
  const v = {
    default: { bg: h ? T.surfaceHover : T.surface, border: T.border, color: T.text },
    primary: { bg: h ? "#2563EB" : T.accent, border: T.accent, color: T.white },
    danger: { bg: h ? "#DC2626" : T.red, border: T.red, color: T.white },
    ghost: { bg: h ? T.surfaceHover : "transparent", border: "transparent", color: T.textSecondary },
  };
  const s = v[variant];
  return (
    <button onClick={onClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)} style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: small ? "6px 12px" : "8px 16px",
      background: s.bg, border: `1px solid ${s.border}`, borderRadius: T.radiusSm, color: s.color,
      fontSize: small ? 12 : 13, fontWeight: 600, fontFamily: T.font, cursor: "pointer", transition: "all 0.15s",
      letterSpacing: 0.2, ...style,
    }}>
      {children}
    </button>
  );
}

// ═══════════════════════════════════════════════════════════════
// HEADER
// ═══════════════════════════════════════════════════════════════
function Header({ page, onNav }) {
  return (
    <header style={{ background: T.surface, borderBottom: `1px solid ${T.border}`, position: "sticky", top: 0, zIndex: 100 }}>
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "0 28px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 56 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 30, height: 30, borderRadius: 6, background: `linear-gradient(135deg, ${T.accent}, ${T.purple})`, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icons.Shield s={15}/>
            </div>
            <span style={{ fontWeight: 700, fontSize: 14, color: T.text, letterSpacing: -0.3 }}>Compliance Ops</span>
            <span style={{ fontSize: 11, color: T.textMuted, padding: "2px 8px", background: T.surfaceAlt, borderRadius: 4, fontWeight: 600, border: `1px solid ${T.border}` }}>OP Internal</span>
          </div>
          <div style={{ width: 1, height: 24, background: T.border, margin: "0 4px" }} />
          <nav style={{ display: "flex", gap: 2 }}>
            {[
              { key: "dashboard", label: "Dashboard", icon: <Icons.BarChart s={15}/> },
              { key: "cases", label: "Cases", icon: <Icons.List s={15}/> },
            ].map(({ key, label, icon }) => (
              <button key={key} onClick={() => onNav(key)} style={{
                display: "flex", alignItems: "center", gap: 5, padding: "7px 14px",
                background: page === key ? T.accentBg : "transparent",
                color: page === key ? T.accentLight : T.textSecondary,
                border: page === key ? `1px solid ${T.accentBorder}` : "1px solid transparent",
                borderRadius: T.radiusSm, cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: T.font, transition: "all 0.15s",
              }}>
                {icon}{label}
              </button>
            ))}
          </nav>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 10px", background: T.greenBg, borderRadius: 6, border: `1px solid ${T.greenBorder}` }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.green, animation: "pulse 2s ease-in-out infinite" }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: T.green }}>Live</span>
          </div>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: T.accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ color: T.white, fontSize: 11, fontWeight: 700 }}>KN</span>
          </div>
          <span style={{ fontSize: 12, color: T.textSecondary, fontWeight: 500 }}>Kaisa Nieminen</span>
        </div>
      </div>
    </header>
  );
}

// ═══════════════════════════════════════════════════════════════
// DASHBOARD PAGE
// ═══════════════════════════════════════════════════════════════
function DashboardPage({ onNav, onSelectCase, onSetPolling }) {
  const d = DASHBOARD_STATS;
  const openCases = MOCK_CASES.filter(c => c.state !== "RESOLVED" && c.state !== "REJECTED");
  const highCases = MOCK_CASES.filter(c => c.riskLevel === "HIGH" && c.state !== "RESOLVED");

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: T.radiusSm, padding: "10px 14px", fontSize: 12 }}>
        <p style={{ color: T.text, fontWeight: 600, margin: "0 0 6px" }}>{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color, margin: "2px 0" }}>{p.name}: {p.value}</p>
        ))}
      </div>
    );
  };

  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: 0, letterSpacing: -0.3 }}>Compliance Dashboard</h1>
        <p style={{ color: T.textSecondary, fontSize: 13, margin: "4px 0 0" }}>
          Real-time overview · {new Date().toLocaleDateString("fi-FI", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
      </div>

      {/* KPI strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14, marginBottom: 24 }}>
        <StatCard label="In-Flight Cases" value={d.totalOpen} icon={<Icons.Activity s={18}/>} color={T.accent} sub="Active cases" />
        <StatCard label="High Risk" value={d.highRisk} icon={<Icons.AlertTriangle s={18}/>} color={T.red} sub="Requires immediate action" />
        <StatCard label="Medium Risk" value={d.mediumRisk} icon={<Icons.Clock s={18}/>} color={T.amber} sub="Under review" />
        <StatCard label="Resolved" value={d.resolved} icon={<Icons.Check s={18}/>} color={T.green} sub="This week" />
        <StatCard label="Avg Resolution" value={`${d.avgResolutionHours}h`} icon={<Icons.Clock s={18}/>} sub="Mean time to close" />
      </div>

      {/* Charts row */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 24 }}>
        {/* Cases by state - bar */}
        <Card style={{ padding: "20px 22px" }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px", letterSpacing: -0.2 }}>Cases by Status</h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={d.byState} barSize={32}>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
              <XAxis dataKey="state" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="count" name="Cases" radius={[4, 4, 0, 0]}>
                {d.byState.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Risk distribution - donut */}
        <Card style={{ padding: "20px 22px" }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px", letterSpacing: -0.2 }}>Risk Distribution</h3>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <ResponsiveContainer width="55%" height={200}>
              <PieChart>
                <Pie data={d.byRisk} innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="count" nameKey="risk">
                  {d.byRisk.map((entry, i) => <Cell key={i} fill={entry.color} stroke={T.surface} strokeWidth={2} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {d.byRisk.map((r) => (
                <div key={r.risk} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: r.color }} />
                  <span style={{ fontSize: 12, color: T.textSecondary }}>{r.risk}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: T.text, marginLeft: "auto" }}>{r.count}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Weekly trend - area */}
        <Card style={{ padding: "20px 22px" }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px", letterSpacing: -0.2 }}>Weekly Trend</h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={d.trend}>
              <defs>
                <linearGradient id="gCases" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={T.accent} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={T.accent} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gResolved" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={T.green} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={T.green} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="cases" name="Opened" stroke={T.accent} fill="url(#gCases)" strokeWidth={2} />
              <Area type="monotone" dataKey="resolved" name="Resolved" stroke={T.green} fill="url(#gResolved)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Daily bar + opened/resolved */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 24 }}>
        <Card style={{ padding: "20px 22px" }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px", letterSpacing: -0.2 }}>This Week — Daily Activity</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={d.byDay} barGap={4}>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="opened" name="Opened" fill={T.accent} radius={[3, 3, 0, 0]} barSize={20} />
              <Bar dataKey="resolved" name="Resolved" fill={T.green} radius={[3, 3, 0, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Case type breakdown */}
        <Card style={{ padding: "20px 22px" }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: "0 0 18px", letterSpacing: -0.2 }}>Cases by Process Type</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={d.byType} layout="vertical" barSize={24}>
              <CartesianGrid strokeDasharray="3 3" stroke={T.border} horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: T.textMuted }} axisLine={false} tickLine={false} allowDecimals={false} />
              <YAxis type="category" dataKey="type" tick={{ fontSize: 11, fill: T.textSecondary }} axisLine={false} tickLine={false} width={120} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="count" name="Cases" fill={T.purple} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* High risk cases needing attention */}
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "16px 22px", borderBottom: `1px solid ${T.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Icons.AlertTriangle s={16} />
            <h3 style={{ fontSize: 13, fontWeight: 700, color: T.text, margin: 0 }}>Priority Cases — Requires Action</h3>
            <span style={{ fontSize: 11, fontWeight: 700, background: T.redBg, color: T.red, padding: "2px 8px", borderRadius: 10, border: `1px solid ${T.redBorder}` }}>{highCases.length}</span>
          </div>
          <Btn small onClick={() => onNav("cases")}>View all cases</Btn>
        </div>
        {highCases.map((c, i) => (
          <div key={c.caseId} onClick={() => onSelectCase(c)} style={{
            display: "grid", gridTemplateColumns: "120px 1fr 100px 100px 120px 40px",
            padding: "14px 22px", borderBottom: i < highCases.length - 1 ? `1px solid ${T.border}` : "none",
            alignItems: "center", cursor: "pointer", transition: "background 0.1s",
          }} onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover} onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
            <span style={{ fontSize: 12, fontWeight: 600, color: T.accentLight, fontFamily: T.mono }}>{c.caseId}</span>
            <div>
              <p style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: 0 }}>{c.customerName}</p>
              <p style={{ fontSize: 11, color: T.textMuted, margin: "2px 0 0" }}>{c.type.replace(/-/g, " ")}</p>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: T.text, fontFamily: T.mono }}>{c.amount || "—"}</span>
            <RiskBadge level={c.riskLevel} />
            <StateBadge state={c.state} />
            <span style={{ color: T.textMuted }}><Icons.ChevronRight /></span>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CASES LIST PAGE
// ═══════════════════════════════════════════════════════════════
function CasesPage({ onSelectCase }) {
  const [filter, setFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    return MOCK_CASES.filter(c => {
      if (filter !== "ALL" && c.state !== filter) return false;
      if (riskFilter !== "ALL" && c.riskLevel !== riskFilter) return false;
      if (search && !c.customerName.toLowerCase().includes(search.toLowerCase()) && !c.caseId.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [filter, riskFilter, search]);

  const FilterBtn = ({ label, value, current, setter, count }) => {
    const active = current === value;
    return (
      <button onClick={() => setter(value)} style={{
        padding: "5px 12px", borderRadius: 6, border: `1px solid ${active ? T.accentBorder : T.border}`,
        background: active ? T.accentBg : "transparent", color: active ? T.accentLight : T.textSecondary,
        fontSize: 12, fontWeight: 600, fontFamily: T.font, cursor: "pointer", transition: "all 0.15s",
        display: "flex", alignItems: "center", gap: 5,
      }}>
        {label}
        {count !== undefined && <span style={{ fontSize: 10, fontWeight: 700, background: active ? T.accent : T.surfaceAlt, color: active ? T.white : T.textMuted, padding: "1px 6px", borderRadius: 8 }}>{count}</span>}
      </button>
    );
  };

  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: 0, letterSpacing: -0.3 }}>Compliance Cases</h1>
        <p style={{ color: T.textSecondary, fontSize: 13, margin: "4px 0 0" }}>All flagged process instances from Camunda</p>
      </div>

      {/* Filters */}
      <Card style={{ padding: "14px 20px", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}`, flex: "0 0 240px" }}>
            <Icons.Search />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search cases or customers..." style={{
              background: "transparent", border: "none", outline: "none", color: T.text, fontSize: 12, fontFamily: T.font, width: "100%",
            }} />
          </div>
          <div style={{ width: 1, height: 24, background: T.border }} />
          <span style={{ fontSize: 11, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8 }}>Status:</span>
          <div style={{ display: "flex", gap: 4 }}>
            <FilterBtn label="All" value="ALL" current={filter} setter={setFilter} count={MOCK_CASES.length} />
            <FilterBtn label="Open" value="OPEN" current={filter} setter={setFilter} count={MOCK_CASES.filter(c => c.state === "OPEN").length} />
            <FilterBtn label="In Review" value="IN_REVIEW" current={filter} setter={setFilter} count={MOCK_CASES.filter(c => c.state === "IN_REVIEW").length} />
            <FilterBtn label="Escalated" value="ESCALATED" current={filter} setter={setFilter} count={MOCK_CASES.filter(c => c.state === "ESCALATED").length} />
            <FilterBtn label="Resolved" value="RESOLVED" current={filter} setter={setFilter} count={MOCK_CASES.filter(c => c.state === "RESOLVED").length} />
          </div>
          <div style={{ width: 1, height: 24, background: T.border }} />
          <span style={{ fontSize: 11, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8 }}>Risk:</span>
          <div style={{ display: "flex", gap: 4 }}>
            <FilterBtn label="All" value="ALL" current={riskFilter} setter={setRiskFilter} />
            <FilterBtn label="High" value="HIGH" current={riskFilter} setter={setRiskFilter} />
            <FilterBtn label="Medium" value="MEDIUM" current={riskFilter} setter={setRiskFilter} />
            <FilterBtn label="Low" value="LOW" current={riskFilter} setter={setRiskFilter} />
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "120px 1.2fr 0.8fr 100px 90px 110px 110px", padding: "12px 22px", background: T.surfaceAlt, borderBottom: `1px solid ${T.border}`, fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: 0.6 }}>
          <span>Case ID</span><span>Customer</span><span>Type</span><span>Amount</span><span>Risk</span><span>Status</span><span>Created</span>
        </div>
        {filtered.length === 0 && (
          <div style={{ padding: 40, textAlign: "center", color: T.textMuted, fontSize: 13 }}>No cases match your filters.</div>
        )}
        {filtered.map((c, i) => (
          <div key={c.caseId} onClick={() => onSelectCase(c)} style={{
            display: "grid", gridTemplateColumns: "120px 1.2fr 0.8fr 100px 90px 110px 110px",
            padding: "14px 22px", borderBottom: i < filtered.length - 1 ? `1px solid ${T.border}` : "none",
            alignItems: "center", cursor: "pointer", transition: "background 0.1s",
          }} onMouseEnter={e => e.currentTarget.style.background = T.surfaceHover} onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
            <span style={{ fontSize: 12, fontWeight: 600, color: T.accentLight, fontFamily: T.mono }}>{c.caseId}</span>
            <div>
              <p style={{ fontSize: 13, fontWeight: 600, color: T.text, margin: 0 }}>{c.customerName}</p>
              <p style={{ fontSize: 11, color: T.textMuted, margin: "2px 0 0" }}>{c.customerId} · {c.persona}</p>
            </div>
            <span style={{ fontSize: 12, color: T.textSecondary, textTransform: "capitalize" }}>{c.type.replace(/-/g, " ")}</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: T.text, fontFamily: T.mono }}>{c.amount || "—"}</span>
            <RiskBadge level={c.riskLevel} />
            <StateBadge state={c.state} />
            <span style={{ fontSize: 11, color: T.textMuted }}>{new Date(c.createdAt).toLocaleDateString("fi-FI")}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// CASE DETAIL PAGE
// ═══════════════════════════════════════════════════════════════
function CaseDetailPage({ caseData, onBack, onSetPolling }) {
  const c = caseData;
  const [action, setAction] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);

  // Fetch user tasks for this process instance
  useEffect(() => {
    if (!c.processInstanceKey) return;
    
    const fetchTasks = async () => {
      setTasksLoading(true);
      try {
        const result = await api.getTasksByProcess(c.processInstanceKey);
        setTasks(result.items || []);
      } catch (err) {
        console.error("Failed to fetch tasks:", err);
        setTasks([]);
      } finally {
        setTasksLoading(false);
      }
    };

    fetchTasks();
  }, [c.processInstanceKey]);
  const formatTime = (ts) => {
    const d = new Date(ts);
    return `${d.toLocaleDateString("fi-FI")} ${d.toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" })}`;
  };

  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      <button onClick={onBack} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: T.textSecondary, cursor: "pointer", padding: 0, marginBottom: 20, fontSize: 13, fontFamily: T.font, fontWeight: 500 }}>
        <Icons.ArrowLeft /> Back to cases
      </button>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: T.text, margin: 0, letterSpacing: -0.3 }}>{c.caseId}</h1>
            <RiskBadge level={c.riskLevel} />
            <StateBadge state={c.state} />
          </div>
          <p style={{ color: T.textSecondary, fontSize: 13, margin: 0 }}>
            {c.customerName} · {c.customerId} · {c.type.replace(/-/g, " ")} · {c.amount || "N/A"}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {c.state !== "RESOLVED" && (
            <>
              <Btn variant="primary" onClick={() => setAction("resolve")}>
                <Icons.Check s={14}/> Resolve
              </Btn>
              {c.state !== "ESCALATED" && (
                <Btn variant="danger" onClick={() => setAction("escalate")}>
                  <Icons.ArrowUp /> Escalate
                </Btn>
              )}
            </>
          )}
        </div>
      </div>

      {action && (
        <Card style={{ padding: 20, marginBottom: 20, border: `1px solid ${action === "resolve" ? T.greenBorder : T.redBorder}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            {action === "resolve" ? <Icons.Check s={16}/> : <Icons.AlertTriangle s={16}/>}
            <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0 }}>
              {action === "resolve" ? "Resolve Case" : "Escalate Case"}
            </h3>
          </div>
          <textarea placeholder={action === "resolve" ? "Resolution notes (required)..." : "Escalation reason (required)..."} style={{
            width: "100%", minHeight: 80, padding: 12, background: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: T.radiusSm,
            color: T.text, fontSize: 13, fontFamily: T.font, resize: "vertical", outline: "none", boxSizing: "border-box",
          }} />
          <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "flex-end" }}>
            <Btn onClick={() => setAction(null)}>Cancel</Btn>
            <Btn variant={action === "resolve" ? "primary" : "danger"}>
              {action === "resolve" ? "Confirm Resolution" : "Confirm Escalation"}
            </Btn>
          </div>
        </Card>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
        {/* Flag reason */}
        <Card style={{ padding: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: T.redBg, display: "flex", alignItems: "center", justifyContent: "center", color: T.red }}>
              <Icons.AlertTriangle s={15}/>
            </div>
            <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0 }}>Flag Reason</h3>
          </div>
          <p style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.65, margin: 0 }}>{c.flagReason}</p>
        </Card>

        {/* Recommended actions */}
        <Card style={{ padding: 22 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <div style={{ width: 28, height: 28, borderRadius: 6, background: T.accentBg, display: "flex", alignItems: "center", justifyContent: "center", color: T.accent }}>
              <Icons.FileText s={15}/>
            </div>
            <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0 }}>Recommended Next Steps</h3>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {c.recommendedActions.map((a, i) => (
              <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 12px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}` }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: T.accent, background: T.accentBg, borderRadius: 4, padding: "2px 7px", marginTop: 1, flexShrink: 0 }}>{i + 1}</span>
                <span style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5 }}>{a}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Case metadata */}
      <Card style={{ padding: 22, marginBottom: 16 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: "0 0 14px" }}>Case Details</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
          {[
            ["Process Instance", c.processInstanceKey],
            ["Process Type", c.type.replace(/-/g, " ")],
            ["Customer Type", c.persona],
            ["Assignee", c.assignee || "Unassigned"],
            ["Created", formatTime(c.createdAt)],
            ["Customer ID", c.customerId],
            ["Amount", c.amount || "N/A"],
            ["Risk Score", c.auditTrail.find(a => a.action === "Risk assessment")?.detail.match(/Score: (\d+)/)?.[1] + "/100" || "—"],
          ].map(([k, v]) => (
            <div key={k}>
              <p style={{ fontSize: 11, color: T.textMuted, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.6, margin: "0 0 4px" }}>{k}</p>
              <p style={{ fontSize: 13, color: T.text, fontWeight: 500, margin: 0, fontFamily: k.includes("Instance") || k.includes("ID") ? T.mono : T.font, textTransform: k === "Process Type" || k === "Customer Type" ? "capitalize" : "none" }}>{v}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Audit trail */}
      <Card style={{ padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
          <div style={{ width: 28, height: 28, borderRadius: 6, background: T.purpleBg, display: "flex", alignItems: "center", justifyContent: "center", color: T.purple }}>
            <Icons.Clock s={15}/>
          </div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: T.text, margin: 0 }}>Audit Trail</h3>
          <span style={{ fontSize: 11, color: T.textMuted, fontWeight: 600, marginLeft: 4 }}>{c.auditTrail.length} entries</span>
        </div>
        <div style={{ position: "relative" }}>
          {/* Timeline line */}
          <div style={{ position: "absolute", left: 15, top: 8, bottom: 8, width: 2, background: T.border, borderRadius: 1 }} />

          {c.auditTrail.map((entry, i) => {
            const isSystem = entry.actor === "System" || entry.actor.includes("Engine");
            const isHuman = !isSystem;
            return (
              <div key={i} style={{ display: "flex", gap: 16, padding: "10px 0", position: "relative" }}>
                {/* Timeline dot */}
                <div style={{ width: 32, display: "flex", justifyContent: "center", flexShrink: 0, position: "relative", zIndex: 1 }}>
                  <div style={{
                    width: 10, height: 10, borderRadius: "50%", marginTop: 4,
                    background: isHuman ? T.accent : T.textMuted,
                    border: `2px solid ${T.surface}`,
                    boxShadow: isHuman ? `0 0 0 3px ${T.accentBg}` : "none",
                  }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: isHuman ? T.accentLight : T.textSecondary }}>{entry.actor}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: T.text }}>{entry.action}</span>
                    <span style={{ fontSize: 11, color: T.textMuted, marginLeft: "auto", fontFamily: T.mono, flexShrink: 0 }}>{formatTime(entry.timestamp)}</span>
                  </div>
                  <p style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.55, margin: 0, padding: "6px 10px", background: T.surfaceAlt, borderRadius: T.radiusSm, border: `1px solid ${T.border}` }}>
                    {entry.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function ComplianceDashboard() {
  const [page, setPage] = useState("dashboard");
  const [selectedCase, setSelectedCase] = useState(null);
  const [isPollingActive, setIsPollingActive] = useState(false);
  const [pollingStopFn, setPollingStopFn] = useState(null);

  const navigate = useCallback((p) => {
    setPage(p);
    setSelectedCase(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const selectCase = useCallback((c) => {
    setSelectedCase(c);
    setPage("detail");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const handleStopPolling = () => {
    if (pollingStopFn) {
      pollingStopFn();
      setIsPollingActive(false);
      setPollingStopFn(null);
    }
  };

  const renderPage = () => {
    if (page === "detail" && selectedCase) {
      return <CaseDetailPage caseData={selectedCase} onBack={() => navigate("cases")} onSetPolling={(stopFn) => { setIsPollingActive(true); setPollingStopFn(() => stopFn); }} />;
    }
    switch (page) {
      case "dashboard": return <DashboardPage onNav={navigate} onSelectCase={selectCase} onSetPolling={(stopFn) => { setIsPollingActive(true); setPollingStopFn(() => stopFn); }} />;
      case "cases": return <CasesPage onSelectCase={selectCase} />;
      default: return <DashboardPage onNav={navigate} onSelectCase={selectCase} onSetPolling={(stopFn) => { setIsPollingActive(true); setPollingStopFn(() => stopFn); }} />;
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Outfit:wght@300;400;500;600;700;800&display=swap');
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { background: ${T.bg}; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
        ::selection { background: ${T.accentBg}; color: ${T.accent}; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: ${T.bg}; }
        ::-webkit-scrollbar-thumb { background: ${T.border}; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: ${T.borderLight}; }
      `}</style>
      <div style={{ fontFamily: T.font, color: T.text, minHeight: "100vh", background: T.bg }}>
        <Header page={page === "detail" ? "cases" : page} onNav={navigate} />
        
        {/* Admin Control Panel */}
        {isPollingActive && (
          <div style={{ background: T.surface, borderBottom: `1px solid ${T.border}`, padding: "16px 28px", maxWidth: 1400, margin: "0 auto" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <div>
                <p style={{ fontSize: 13, fontWeight: 600, color: T.textSecondary, margin: "0 0 6px 0", textTransform: "uppercase", letterSpacing: 0.5 }}>Polling Active</p>
                <p style={{ fontSize: 12, color: T.textMuted, margin: 0 }}>Status updates and tasks are being polled from Camunda. Press the button below to stop.</p>
              </div>
              <button
                onClick={handleStopPolling}
                style={{
                  background: T.red,
                  border: `1px solid ${T.red}`,
                  color: T.white,
                  padding: "10px 16px",
                  borderRadius: T.radiusSm,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: T.font,
                  flexShrink: 0,
                  transition: "all 0.2s",
                }}
                onMouseOver={(e) => e.target.style.background = "#DC2626"}
                onMouseOut={(e) => e.target.style.background = T.red}
              >
                Stop Polling
              </button>
            </div>
          </div>
        )}
        
        <main style={{ maxWidth: 1400, margin: "0 auto", padding: "24px 28px 64px" }}>
          {renderPage()}
        </main>
      </div>
    </>
  );
}
