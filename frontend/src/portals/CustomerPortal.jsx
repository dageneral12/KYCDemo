import { useState, useEffect, useCallback, useRef } from "react";

// ─── DESIGN TOKENS ───
const TOKENS = {
  orange: "#FF6A13",
  orangeLight: "#FFF3EC",
  orangeHover: "#E55A06",
  navy: "#00205B",
  navyLight: "#1A3A7A",
  dark: "#1B1F2A",
  text: "#2D3142",
  textSecondary: "#6B7280",
  textMuted: "#9CA3AF",
  bg: "#F7F8FA",
  white: "#FFFFFF",
  border: "#E5E7EB",
  borderLight: "#F0F1F4",
  success: "#059669",
  successBg: "#ECFDF5",
  warning: "#D97706",
  warningBg: "#FFFBEB",
  error: "#DC2626",
  errorBg: "#FEF2F2",
  info: "#2563EB",
  infoBg: "#EFF6FF",
  radius: "12px",
  radiusSm: "8px",
  radiusLg: "16px",
  shadow: "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
  shadowMd: "0 4px 12px rgba(0,0,0,0.08)",
  shadowLg: "0 10px 30px rgba(0,0,0,0.10)",
  font: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  fontMono: "'JetBrains Mono', 'SF Mono', monospace",
};

// ─── MOCK DATA ───
const MOCK_DATA = {
  retail: {
    customerId: "FI-100234567",
    name: "Elina Virtanen",
    greeting: "Hei, Elina",
    email: "elina.virtanen@email.fi",
    phone: "+358 40 123 4567",
    address: "Mannerheimintie 14 B 23, 00100 Helsinki",
    language: "Finnish",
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
    customerId: "FI-BIZ-00456789",
    name: "Nordic Solutions Oy",
    contactPerson: "Markus Korhonen",
    greeting: "Hei, Markus",
    email: "markus.korhonen@nordicsolutions.fi",
    phone: "+358 50 987 6543",
    address: "Aleksanterinkatu 52, 00100 Helsinki",
    vatId: "FI28765432",
    businessId: "2876543-2",
    language: "Finnish",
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

// Fallback data shown when BFF is unreachable
const FALLBACK_REQUESTS = [
  { id: "REQ-2026-0412", type: "Money Transfer", status: "Completed", date: "12.4.2026", amount: "500,00 €" },
  { id: "REQ-2026-0389", type: "Detail Change", status: "Completed", date: "05.4.2026", amount: null },
  { id: "REQ-2026-0401", type: "Loan Application", status: "In Review", date: "08.4.2026", amount: "25 000 €" },
];

function mapCamundaState(state) {
  switch (state) {
    case "ACTIVE": return "In Review";
    case "COMPLETED": return "Completed";
    case "CANCELED": return "Cancelled";
    case "INCIDENT": return "Awaiting Action";
    default: return "Submitted";
  }
}

function useRequests(customerId) {
  const [requests, setRequests] = useState(FALLBACK_REQUESTS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    CamundaBFF.searchRequests(customerId).then((result) => {
      if (result && result.items && result.items.length > 0) {
        const mapped = result.items.map((inst) => {
          // Extract amount from variables.formData.amount or variables.amount
          const loanAmount = inst.variables?.formData?.amount || inst.variables?.amount;
          const referenceNumber = inst.variables?.referenceNumber || inst.processInstanceKey;
          return {
            id: referenceNumber,
            type: (inst.processDefinitionId || "").replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
            status: mapCamundaState(inst.state),
            date: inst.startDate ? new Date(inst.startDate).toLocaleDateString("fi-FI") : "—",
            amount: loanAmount ? `${Number(loanAmount).toLocaleString("fi-FI")} €` : null,
          };
        });
        setRequests(mapped);
      }
      // If null or empty, keep fallback data
      setLoading(false);
    });
  }, [customerId]);

  return { requests, loading };
}

// ─── CAMUNDA BFF SERVICE ───
const BFF_URL = typeof window !== "undefined" && window.__BFF_URL__ ? window.__BFF_URL__ : "http://localhost:3001";

const CamundaBFF = {
  async startProcess(processId, variables) {
    const res = await fetch(`${BFF_URL}/api/process/start`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Session-Id": sessionStorage.getItem("op-session-id") || `sess_${Date.now()}`,
        "X-Device-Type": window.innerWidth < 768 ? "mobile" : "desktop",
      },
      body: JSON.stringify({
        processId,
        persona: variables.persona,
        customerId: variables.customerId,
        formData: variables.formData,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: "Request failed" }));
      throw new Error(err.message || `Process start failed (${res.status})`);
    }

    return res.json();
  },

  async searchRequests(customerId) {
    try {
      const res = await fetch(`${BFF_URL}/api/process/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, size: 20 }),
      });
      if (!res.ok) return null;
      return res.json();
    } catch {
      return null; // Graceful fallback to mock data
    }
  },

  async uploadDocuments(files) {
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));

      const res = await fetch(`${BFF_URL}/api/documents/upload`, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      return res.json();
    } catch (err) {
      console.error("[BFF] Document upload error:", err);
      throw err;
    }
  },
};

// ─── ICON COMPONENTS ───
const Icons = {
  Shield: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  User: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
  Building: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
      <path d="M9 22V12h6v10" />
      <path d="M8 6h.01M16 6h.01M12 6h.01M8 10h.01M16 10h.01M12 10h.01" />
    </svg>
  ),
  CreditCard: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
      <line x1="1" y1="10" x2="23" y2="10" />
    </svg>
  ),
  Send: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  ),
  FileText: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
      <polyline points="10 9 9 9 8 9" />
    </svg>
  ),
  Check: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  Clock: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  ArrowLeft: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  ),
  ArrowRight: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  ),
  X: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  ),
  Home: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
  Activity: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  ),
  Lock: () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  ),
  Wallet: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="6" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
      <circle cx="17" cy="15" r="1.5" />
    </svg>
  ),
  AlertTriangle: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  ),
};

// ─── STYLE UTILITIES ───
const css = (styles) => styles;

// ─── REUSABLE COMPONENTS ───
function StatusPill({ status }) {
  const map = {
    Submitted: { bg: TOKENS.infoBg, color: TOKENS.info },
    "In Review": { bg: TOKENS.warningBg, color: TOKENS.warning },
    "Awaiting Action": { bg: TOKENS.orangeLight, color: TOKENS.orange },
    Completed: { bg: TOKENS.successBg, color: TOKENS.success },
    Rejected: { bg: TOKENS.errorBg, color: TOKENS.error },
    SUBMITTED: { bg: TOKENS.infoBg, color: TOKENS.info },
  };
  const s = map[status] || map.Submitted;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600, background: s.bg, color: s.color, letterSpacing: 0.2 }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.color }} />
      {status}
    </span>
  );
}

function Card({ children, style, onClick, hover }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: TOKENS.white,
        borderRadius: TOKENS.radius,
        border: `1px solid ${TOKENS.border}`,
        padding: 24,
        boxShadow: hovered && hover ? TOKENS.shadowMd : TOKENS.shadow,
        transition: "all 0.2s ease",
        cursor: onClick ? "pointer" : "default",
        transform: hovered && hover ? "translateY(-2px)" : "none",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Button({ children, variant = "primary", size = "md", onClick, disabled, style, type = "button" }) {
  const [hovered, setHovered] = useState(false);
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
    border: "none", cursor: disabled ? "not-allowed" : "pointer", fontFamily: TOKENS.font,
    fontWeight: 600, transition: "all 0.2s ease", borderRadius: TOKENS.radiusSm,
    opacity: disabled ? 0.5 : 1, letterSpacing: 0.2,
  };
  const sizes = {
    sm: { padding: "8px 16px", fontSize: 13 },
    md: { padding: "12px 24px", fontSize: 14 },
    lg: { padding: "14px 32px", fontSize: 15 },
  };
  const variants = {
    primary: { background: hovered ? TOKENS.orangeHover : TOKENS.orange, color: TOKENS.white },
    secondary: { background: hovered ? TOKENS.borderLight : TOKENS.white, color: TOKENS.text, border: `1px solid ${TOKENS.border}` },
    ghost: { background: hovered ? TOKENS.borderLight : "transparent", color: TOKENS.text },
    navy: { background: hovered ? TOKENS.navyLight : TOKENS.navy, color: TOKENS.white },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ ...base, ...sizes[size], ...variants[variant], ...style }}
    >
      {children}
    </button>
  );
}

function Input({ label, value, onChange, placeholder, type = "text", required, error, hint, disabled, prefix }) {
  const [focused, setFocused] = useState(false);
  return (
    <div style={{ marginBottom: 20 }}>
      {label && (
        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 6, letterSpacing: 0.2 }}>
          {label} {required && <span style={{ color: TOKENS.orange }}>*</span>}
        </label>
      )}
      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        {prefix && (
          <span style={{ position: "absolute", left: 14, color: TOKENS.textSecondary, fontSize: 14, fontWeight: 500 }}>{prefix}</span>
        )}
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            width: "100%", padding: prefix ? "12px 14px 12px 36px" : "12px 14px",
            border: `1.5px solid ${error ? TOKENS.error : focused ? TOKENS.orange : TOKENS.border}`,
            borderRadius: TOKENS.radiusSm, fontSize: 14, fontFamily: TOKENS.font,
            outline: "none", transition: "border-color 0.2s", background: disabled ? TOKENS.bg : TOKENS.white,
            color: TOKENS.text, boxSizing: "border-box",
          }}
        />
      </div>
      {error && <p style={{ color: TOKENS.error, fontSize: 12, marginTop: 4, margin: "4px 0 0" }}>{error}</p>}
      {hint && !error && <p style={{ color: TOKENS.textMuted, fontSize: 12, marginTop: 4, margin: "4px 0 0" }}>{hint}</p>}
    </div>
  );
}

function Select({ label, value, onChange, options, required }) {
  return (
    <div style={{ marginBottom: 20 }}>
      {label && (
        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 6, letterSpacing: 0.2 }}>
          {label} {required && <span style={{ color: TOKENS.orange }}>*</span>}
        </label>
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: "100%", padding: "12px 14px", border: `1.5px solid ${TOKENS.border}`,
          borderRadius: TOKENS.radiusSm, fontSize: 14, fontFamily: TOKENS.font, outline: "none",
          background: TOKENS.white, color: TOKENS.text, cursor: "pointer", boxSizing: "border-box",
          appearance: "none", backgroundImage: `url("data:image/svg+xml,%3Csvg width='12' height='8' viewBox='0 0 12 8' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1.5L6 6.5L11 1.5' stroke='%236B7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
          backgroundRepeat: "no-repeat", backgroundPosition: "right 14px center",
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

function Banner({ type = "success", children, onClose }) {
  const styles = {
    success: { bg: TOKENS.successBg, border: TOKENS.success, color: "#065F46" },
    error: { bg: TOKENS.errorBg, border: TOKENS.error, color: "#991B1B" },
    warning: { bg: TOKENS.warningBg, border: TOKENS.warning, color: "#92400E" },
    info: { bg: TOKENS.infoBg, border: TOKENS.info, color: "#1E40AF" },
  };
  const s = styles[type];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", borderRadius: TOKENS.radiusSm, background: s.bg, borderLeft: `3px solid ${s.border}`, color: s.color, fontSize: 14, marginBottom: 20 }}>
      <div style={{ flex: 1 }}>{children}</div>
      {onClose && <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: s.color, padding: 0 }}><Icons.X /></button>}
    </div>
  );
}

function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.4)", backdropFilter: "blur(4px)" }} />
      <div style={{ position: "relative", background: TOKENS.white, borderRadius: TOKENS.radiusLg, padding: 32, maxWidth: 520, width: "100%", boxShadow: TOKENS.shadowLg, maxHeight: "90vh", overflow: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: TOKENS.dark }}>{title}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: TOKENS.textSecondary, padding: 4 }}><Icons.X /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Spinner({ size = 20 }) {
  return (
    <div style={{
      width: size, height: size, border: `2.5px solid ${TOKENS.border}`,
      borderTopColor: TOKENS.orange, borderRadius: "50%",
      animation: "spin 0.8s linear infinite",
    }} />
  );
}

// ─── HEADER ───
function Header({ persona, onPersonaSwitch, onNavigate, currentPage }) {
  const data = MOCK_DATA[persona];
  return (
    <header style={{ background: TOKENS.white, borderBottom: `1px solid ${TOKENS.border}`, position: "sticky", top: 0, zIndex: 100 }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 64 }}>
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }} onClick={() => onNavigate("home")}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: TOKENS.orange, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <span style={{ color: TOKENS.white, fontWeight: 800, fontSize: 16, fontFamily: TOKENS.font }}>OP</span>
            </div>
            <span style={{ fontWeight: 700, fontSize: 15, color: TOKENS.dark, letterSpacing: -0.3 }}>Financial Group</span>
          </div>
          <div style={{ width: 1, height: 28, background: TOKENS.border, margin: "0 4px" }} />
          {/* Nav */}
          <nav style={{ display: "flex", gap: 4 }}>
            {[
              { key: "home", label: "Overview", icon: <Icons.Home /> },
              { key: "requests", label: "Requests", icon: <Icons.Activity /> },
            ].map(({ key, label, icon }) => (
              <button
                key={key}
                onClick={() => onNavigate(key)}
                style={{
                  display: "flex", alignItems: "center", gap: 6, padding: "8px 14px",
                  background: currentPage === key ? TOKENS.orangeLight : "transparent",
                  color: currentPage === key ? TOKENS.orange : TOKENS.textSecondary,
                  border: "none", borderRadius: TOKENS.radiusSm, cursor: "pointer",
                  fontSize: 13, fontWeight: 600, fontFamily: TOKENS.font, transition: "all 0.15s",
                }}
              >
                {icon}{label}
              </button>
            ))}
          </nav>
        </div>

        {/* Right side */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* Persona Switcher */}
          <div style={{ display: "flex", background: TOKENS.bg, borderRadius: 8, padding: 3, border: `1px solid ${TOKENS.border}` }}>
            {["retail", "business"].map((p) => (
              <button
                key={p}
                onClick={() => onPersonaSwitch(p)}
                style={{
                  display: "flex", alignItems: "center", gap: 6, padding: "6px 14px",
                  background: persona === p ? TOKENS.white : "transparent",
                  boxShadow: persona === p ? "0 1px 3px rgba(0,0,0,0.08)" : "none",
                  color: persona === p ? TOKENS.dark : TOKENS.textSecondary,
                  border: "none", borderRadius: 6, cursor: "pointer",
                  fontSize: 12, fontWeight: 600, fontFamily: TOKENS.font, transition: "all 0.2s",
                }}
              >
                {p === "retail" ? <Icons.User /> : <Icons.Building />}
                {p === "retail" ? "Personal" : "Business"}
              </button>
            ))}
          </div>

          <div style={{ width: 1, height: 28, background: TOKENS.border }} />

          {/* User */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4, color: TOKENS.success, fontSize: 11, fontWeight: 600 }}>
              <Icons.Lock />
              <span>Secure</span>
            </div>
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: TOKENS.navy, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <span style={{ color: TOKENS.white, fontSize: 12, fontWeight: 700 }}>
                {persona === "retail" ? "EV" : "MK"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

// ─── HOME / OVERVIEW ───
function HomePage({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const { requests, loading: requestsLoading } = useRequests(data.customerId);
  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      {/* Greeting */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, color: TOKENS.dark, margin: 0, letterSpacing: -0.5 }}>
          {data.greeting}
        </h1>
        <p style={{ color: TOKENS.textSecondary, fontSize: 15, marginTop: 6, margin: "6px 0 0" }}>
          {persona === "retail" ? "Your personal banking overview" : "Company financial overview"} — {new Date().toLocaleDateString("fi-FI", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
      </div>

      {/* Account cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, marginBottom: 32 }}>
        {data.accounts.map((acc) => (
          <Card key={acc.id} style={{ position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: 0, right: 0, width: 120, height: 120, background: `radial-gradient(circle at top right, ${TOKENS.orangeLight}, transparent)`, borderRadius: "0 0 0 100%" }} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
              <div>
                <p style={{ fontSize: 12, fontWeight: 600, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.8, margin: 0 }}>{acc.type}</p>
                <p style={{ fontSize: 14, fontWeight: 600, color: TOKENS.dark, marginTop: 4, margin: "4px 0 0" }}>{acc.name}</p>
              </div>
              <div style={{ color: TOKENS.orange }}><Icons.Wallet /></div>
            </div>
            <p style={{ fontSize: 28, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px", letterSpacing: -0.5 }}>
              {acc.balance} <span style={{ fontSize: 16, fontWeight: 500, color: TOKENS.textSecondary }}>{acc.currency}</span>
            </p>
            <p style={{ fontSize: 12, color: TOKENS.textMuted, margin: 0, fontFamily: TOKENS.fontMono }}>{acc.id}</p>
          </Card>
        ))}
      </div>

      {/* Action tiles */}
      <div style={{ marginBottom: 32 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, marginBottom: 16, margin: "0 0 16px" }}>Quick actions</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
          {[
            { key: "details", icon: <Icons.FileText />, title: persona === "retail" ? "Update details" : "Company details", desc: persona === "retail" ? "Change your contact information" : "Update company contact information" },
            { key: "loan", icon: <Icons.CreditCard />, title: persona === "retail" ? "Apply for loan" : "Business financing", desc: persona === "retail" ? "Personal loan application" : "Apply for business financing" },
            { key: "transfer", icon: <Icons.Send />, title: "Transfer money", desc: persona === "retail" ? "Send between accounts or to others" : "Business payment or transfer" },
          ].map((action) => (
            <Card key={action.key} hover onClick={() => onNavigate(action.key)} style={{ cursor: "pointer" }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: TOKENS.orangeLight, display: "flex", alignItems: "center", justifyContent: "center", color: TOKENS.orange, marginBottom: 14 }}>
                {action.icon}
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: TOKENS.dark, margin: "0 0 6px" }}>{action.title}</h3>
              <p style={{ fontSize: 13, color: TOKENS.textSecondary, margin: 0, lineHeight: 1.4 }}>{action.desc}</p>
              <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 14, color: TOKENS.orange, fontSize: 13, fontWeight: 600 }}>
                Get started <Icons.ArrowRight />
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Recent activity + Requests side by side */}
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 20 }}>
        {/* Recent Activity */}
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ padding: "18px 24px", borderBottom: `1px solid ${TOKENS.borderLight}` }}>
            <h2 style={{ fontSize: 15, fontWeight: 700, color: TOKENS.dark, margin: 0 }}>Recent activity</h2>
          </div>
          <div>
            {data.recentActivity.map((item, i) => (
              <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 24px", borderBottom: i < data.recentActivity.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}>
                <div>
                  <p style={{ fontSize: 14, fontWeight: 500, color: TOKENS.dark, margin: 0 }}>{item.desc}</p>
                  <p style={{ fontSize: 12, color: TOKENS.textMuted, marginTop: 2, margin: "2px 0 0" }}>{item.date}</p>
                </div>
                <span style={{ fontSize: 14, fontWeight: 600, color: item.type === "credit" ? TOKENS.success : TOKENS.text, fontFamily: TOKENS.fontMono }}>
                  {item.amount}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Recent Requests */}
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ padding: "18px 24px", borderBottom: `1px solid ${TOKENS.borderLight}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 style={{ fontSize: 15, fontWeight: 700, color: TOKENS.dark, margin: 0 }}>Submitted requests</h2>
            <button onClick={() => onNavigate("requests")} style={{ background: "none", border: "none", color: TOKENS.orange, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: TOKENS.font }}>View all</button>
          </div>
          <div>
            {requests.slice(0, 3).map((req, i) => (
              <div key={req.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 24px", borderBottom: i < Math.min(requests.length, 3) - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}>
                <div>
                  <p style={{ fontSize: 14, fontWeight: 500, color: TOKENS.dark, margin: 0 }}>{req.type}</p>
                  <p style={{ fontSize: 12, color: TOKENS.textMuted, marginTop: 2, margin: "2px 0 0" }}>{req.id} · {req.date}</p>
                </div>
                <StatusPill status={req.status} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── CHANGE DETAILS ───
function DetailsPage({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const [form, setForm] = useState(() =>
    persona === "retail"
      ? { name: data.name, email: data.email, phone: data.phone, address: data.address, language: data.language }
      : { companyName: data.name, contactPerson: data.contactPerson, email: data.email, phone: data.phone, address: data.address, vatId: data.vatId, businessId: data.businessId, language: data.language }
  );
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setForm(persona === "retail"
      ? { name: data.name, email: data.email, phone: data.phone, address: data.address, language: data.language }
      : { companyName: data.name, contactPerson: data.contactPerson, email: data.email, phone: data.phone, address: data.address, vatId: data.vatId, businessId: data.businessId, language: data.language }
    );
    setResult(null);
    setErrors({});
  }, [persona]);

  const validate = () => {
    const e = {};
    if (!form.email || !form.email.includes("@")) e.email = "Enter a valid email address";
    if (!form.phone) e.phone = "Phone number is required";
    if (persona === "business" && !form.vatId) e.vatId = "VAT ID is required";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);
    try {
      const res = await CamundaBFF.startProcess("customer-details-update", {
        persona,
        customerId: data.customerId,
        requestType: "customer-details-update",
        formData: form,
      });
      setResult(res);
    } catch (err) {
      setResult({ error: true });
    }
    setSubmitting(false);
  };

  const set = (key) => (val) => setForm((p) => ({ ...p, [key]: val }));

  if (result && !result.error) {
    return (
      <div style={{ animation: "fadeIn 0.3s ease" }}>
        <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}>
          <Icons.ArrowLeft /> Back to overview
        </button>
        <Card style={{ maxWidth: 560, textAlign: "center", padding: "48px 40px" }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: TOKENS.successBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px", color: TOKENS.success }}>
            <Icons.Check />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Details update submitted</h2>
          <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px", lineHeight: 1.5 }}>
            Your request has been submitted for processing. You'll be notified once the changes are confirmed.
          </p>
          <div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 16, marginBottom: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>Reference</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, fontFamily: TOKENS.fontMono }}>{result.referenceNumber}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>Status</span>
              <StatusPill status="SUBMITTED" />
            </div>
          </div>
          <Button onClick={() => onNavigate("home")}>Return to overview</Button>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}>
        <Icons.ArrowLeft /> Back to overview
      </button>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>
        {persona === "retail" ? "Update your details" : "Update company details"}
      </h1>
      <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 28px" }}>
        {persona === "retail" ? "Review and update your personal contact information." : "Review and update your company's contact information."}
      </p>

      {result?.error && <Banner type="error" onClose={() => setResult(null)}>Something went wrong. Please try again.</Banner>}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32 }}>
        {/* Current details */}
        <Card style={{ background: TOKENS.bg, border: "none" }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.8, margin: "0 0 20px" }}>Current details</h3>
          {Object.entries(persona === "retail"
            ? { "Full name": data.name, Email: data.email, Phone: data.phone, Address: data.address, Language: data.language }
            : { "Company name": data.name, "Contact person": data.contactPerson, Email: data.email, Phone: data.phone, Address: data.address, "VAT ID": data.vatId, "Business ID": data.businessId, Language: data.language }
          ).map(([k, v]) => (
            <div key={k} style={{ marginBottom: 14 }}>
              <p style={{ fontSize: 12, color: TOKENS.textMuted, margin: "0 0 2px" }}>{k}</p>
              <p style={{ fontSize: 14, color: TOKENS.dark, fontWeight: 500, margin: 0 }}>{v}</p>
            </div>
          ))}
        </Card>

        {/* Form */}
        <Card>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.8, margin: "0 0 20px" }}>Edit details</h3>
          {persona === "retail" ? (
            <>
              <Input label="Full name" value={form.name} onChange={set("name")} required />
              <Input label="Email" value={form.email} onChange={set("email")} type="email" required error={errors.email} />
              <Input label="Phone" value={form.phone} onChange={set("phone")} required error={errors.phone} />
              <Input label="Address" value={form.address} onChange={set("address")} />
              <Select label="Preferred language" value={form.language} onChange={set("language")} options={[{ value: "Finnish", label: "Finnish" }, { value: "Swedish", label: "Swedish" }, { value: "English", label: "English" }]} />
            </>
          ) : (
            <>
              <Input label="Company name" value={form.companyName} onChange={set("companyName")} required />
              <Input label="Contact person" value={form.contactPerson} onChange={set("contactPerson")} required />
              <Input label="Email" value={form.email} onChange={set("email")} type="email" required error={errors.email} />
              <Input label="Phone" value={form.phone} onChange={set("phone")} required error={errors.phone} />
              <Input label="Address" value={form.address} onChange={set("address")} />
              <Input label="VAT ID" value={form.vatId} onChange={set("vatId")} required error={errors.vatId} />
              <Input label="Business ID" value={form.businessId} onChange={set("businessId")} />
              <Select label="Preferred language" value={form.language} onChange={set("language")} options={[{ value: "Finnish", label: "Finnish" }, { value: "Swedish", label: "Swedish" }, { value: "English", label: "English" }]} />
            </>
          )}
          <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? <><Spinner size={16} /> Submitting...</> : "Submit changes"}
            </Button>
            <Button variant="secondary" onClick={() => onNavigate("home")}>Cancel</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── LOAN APPLICATION ───
function LoanPage({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() =>
    persona === "retail"
      ? { amount: "15000", term: "36", purpose: "home-improvement", employment: "employed", monthlyIncome: "4200" }
      : { amount: "150000", turnover: "2400000", purpose: "expansion", entityType: "limited-company", contactPerson: data.contactPerson }
  );
  const [documents, setDocuments] = useState({
    proofOfAddress: null,
    proofOfIncome: null,
    proofOfIdentity: null,
    proofOfCompanyRegistration: null,
    proofOfVatNumber: null,
  });
  const [uploadedDocuments, setUploadedDocuments] = useState({});
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    setForm(persona === "retail"
      ? { amount: "15000", term: "36", purpose: "home-improvement", employment: "employed", monthlyIncome: "4200" }
      : { amount: "150000", turnover: "2400000", purpose: "expansion", entityType: "limited-company", contactPerson: data.contactPerson }
    );
    setDocuments({
      proofOfAddress: null,
      proofOfIncome: null,
      proofOfIdentity: null,
      proofOfCompanyRegistration: null,
      proofOfVatNumber: null,
    });
    setUploadedDocuments({});
    setUploadingDocuments(false);
    setUploadError("");
    setStep(1);
    setResult(null);
  }, [persona]);

  const requiredDocuments = persona === "retail"
    ? [
        { key: "proofOfAddress", label: "Proof of address" },
        { key: "proofOfIncome", label: "Proof of income" },
        { key: "proofOfIdentity", label: "Proof of identity" },
      ]
    : [
        { key: "proofOfAddress", label: "Proof of address" },
        { key: "proofOfIncome", label: "Proof of income" },
        { key: "proofOfIdentity", label: "Proof of identity" },
        { key: "proofOfCompanyRegistration", label: "Proof of company registration" },
        { key: "proofOfVatNumber", label: "Proof of VAT number" },
      ];

  const set = (key) => (val) => setForm((p) => ({ ...p, [key]: val }));
  const setDocument = (key) => (event) => {
    const file = event.target.files?.[0] || null;
    setDocuments((prev) => ({ ...prev, [key]: file }));
    // Changing files invalidates previously uploaded references.
    setUploadedDocuments({});
    setUploadError("");
  };

  const allRequiredDocsUploaded = requiredDocuments.every(({ key }) => Boolean(documents[key]));

  const uploadDocumentsBeforeReview = async () => {
    const filesToUpload = requiredDocuments.map(({ key }) => documents[key]).filter(Boolean);

    if (filesToUpload.length !== requiredDocuments.length) {
      throw new Error("Please upload all required documents first.");
    }

    setUploadingDocuments(true);
    setUploadError("");
    try {
      const uploadRes = await CamundaBFF.uploadDocuments(filesToUpload);
      const mapped = Object.fromEntries(
        requiredDocuments.map(({ key }, index) => {
          const uploadedDoc = uploadRes.documents?.[index];
          if (!uploadedDoc?.documentId) {
            throw new Error("Document upload did not return documentId");
          }
          return [key, uploadedDoc];
        })
      );
      setUploadedDocuments(mapped);
      setStep(4);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Document upload failed.");
    } finally {
      setUploadingDocuments(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      if (Object.keys(uploadedDocuments).length !== requiredDocuments.length) {
        throw new Error("Upload documents before submitting the application.");
      }

      const res = await CamundaBFF.startProcess("loan-application", {
        persona,
        customerId: data.customerId,
        requestType: "loan-application",
        formData: {
          ...form,
          uploadedDocuments,
        },
      });
      setResult(res);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Submitting application failed.");
      setResult({ error: true });
    }
    setSubmitting(false);
  };

  if (result && !result.error) {
    return (
      <div style={{ animation: "fadeIn 0.3s ease" }}>
        <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}>
          <Icons.ArrowLeft /> Back to overview
        </button>
        <Card style={{ maxWidth: 560, textAlign: "center", padding: "48px 40px" }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: TOKENS.successBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px", color: TOKENS.success }}>
            <Icons.Check />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Application received</h2>
          <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px", lineHeight: 1.5 }}>
            Your {persona === "retail" ? "loan" : "financing"} application has been submitted. We'll review it and get back to you within 1–3 business days.
          </p>
          <div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 16, marginBottom: 24, textAlign: "left" }}>
            {[
              ["Reference", result.referenceNumber],
              [persona === "retail" ? "Loan amount" : "Financing amount", `${Number(form.amount).toLocaleString("fi-FI")} €`],
              ["Status", null],
            ].map(([k, v], i) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: i < 2 ? 10 : 0 }}>
                <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{k}</span>
                {v ? <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, fontFamily: i === 0 ? TOKENS.fontMono : TOKENS.font }}>{v}</span> : <StatusPill status="In Review" />}
              </div>
            ))}
          </div>
          <Button onClick={() => onNavigate("home")}>Return to overview</Button>
        </Card>
      </div>
    );
  }

  const totalSteps = 4;
  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      <button onClick={() => step > 1 ? setStep(step - 1) : onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}>
        <Icons.ArrowLeft /> {step > 1 ? "Previous step" : "Back to overview"}
      </button>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>
        {persona === "retail" ? "Personal loan application" : "Business financing application"}
      </h1>
      <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px" }}>
        Step {step} of {totalSteps}
      </p>

      <div style={{ display: "flex", gap: 4, marginBottom: 32 }}>
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i < step ? TOKENS.orange : TOKENS.border, transition: "background 0.3s" }} />
        ))}
      </div>

      {result?.error && <Banner type="error" onClose={() => setResult(null)}>Something went wrong. Please try again.</Banner>}
      {uploadError && <Banner type="error" onClose={() => setUploadError("")}>{uploadError}</Banner>}

      <Card style={{ maxWidth: 600 }}>
        {step === 1 && (
          <>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 20px" }}>
              {persona === "retail" ? "Loan details" : "Financing details"}
            </h3>
            <Input label={persona === "retail" ? "Loan amount (€)" : "Financing amount (€)"} value={form.amount} onChange={set("amount")} type="number" prefix="€" required />
            {persona === "retail" && (
              <Select label="Loan term" value={form.term} onChange={set("term")} options={[
                { value: "12", label: "12 months" }, { value: "24", label: "24 months" },
                { value: "36", label: "36 months" }, { value: "48", label: "48 months" },
                { value: "60", label: "60 months" }, { value: "84", label: "84 months" },
              ]} required />
            )}
            <Select label="Purpose" value={form.purpose} onChange={set("purpose")} options={
              persona === "retail"
                ? [{ value: "home-improvement", label: "Home improvement" }, { value: "vehicle", label: "Vehicle purchase" }, { value: "education", label: "Education" }, { value: "other", label: "Other" }]
                : [{ value: "expansion", label: "Business expansion" }, { value: "equipment", label: "Equipment / machinery" }, { value: "working-capital", label: "Working capital" }, { value: "real-estate", label: "Real estate" }, { value: "other", label: "Other" }]
            } required />
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
              <Button onClick={() => setStep(2)}>Continue</Button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 20px" }}>
              {persona === "retail" ? "Your financial details" : "Company financial details"}
            </h3>
            {persona === "retail" ? (
              <>
                <Select label="Employment status" value={form.employment} onChange={set("employment")} options={[
                  { value: "employed", label: "Employed" }, { value: "self-employed", label: "Self-employed" },
                  { value: "retired", label: "Retired" }, { value: "student", label: "Student" },
                ]} required />
                <Input label="Monthly gross income (€)" value={form.monthlyIncome} onChange={set("monthlyIncome")} type="number" prefix="€" required />
              </>
            ) : (
              <>
                <Input label="Annual turnover (€)" value={form.turnover} onChange={set("turnover")} type="number" prefix="€" required />
                <Select label="Legal entity type" value={form.entityType} onChange={set("entityType")} options={[
                  { value: "limited-company", label: "Osakeyhtiö (Oy)" }, { value: "partnership", label: "Kommandiittiyhtiö (Ky)" },
                  { value: "sole-proprietor", label: "Toiminimi" }, { value: "cooperative", label: "Osuuskunta" },
                ]} required />
                <Input label="Contact person" value={form.contactPerson} onChange={set("contactPerson")} required />
              </>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 8 }}>
              <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
              <Button onClick={uploadDocumentsBeforeReview} disabled={!allRequiredDocsUploaded || uploadingDocuments}>
                {uploadingDocuments ? <><Spinner size={16} /> Uploading...</> : "Review"}
              </Button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 6px" }}>Upload documents</h3>
            <p style={{ color: TOKENS.textSecondary, fontSize: 13, margin: "0 0 20px" }}>
              Please upload all required documents before reviewing your application.
            </p>
            <div style={{ display: "grid", gap: 14 }}>
              {requiredDocuments.map(({ key, label }) => (
                <div key={key}>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: TOKENS.text, marginBottom: 6 }}>
                    {label} <span style={{ color: TOKENS.orange }}>*</span>
                  </label>
                  <input
                    type="file"
                    onChange={setDocument(key)}
                    accept=".pdf,.png,.jpg,.jpeg"
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      border: `1px solid ${TOKENS.border}`,
                      borderRadius: TOKENS.radiusSm,
                      background: TOKENS.white,
                      fontFamily: TOKENS.font,
                      fontSize: 13,
                      color: TOKENS.text,
                      boxSizing: "border-box",
                    }}
                  />
                  <p style={{ margin: "6px 0 0", fontSize: 12, color: documents[key] ? TOKENS.success : TOKENS.textMuted }}>
                    {documents[key] ? `Selected: ${documents[key].name}` : "No file selected"}
                  </p>
                </div>
              ))}
            </div>
            {!allRequiredDocsUploaded && (
              <Banner type="warning">Please upload all required documents to continue.</Banner>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 8 }}>
              <Button variant="secondary" onClick={() => setStep(2)}>Back</Button>
              <Button onClick={() => setStep(4)} disabled={!allRequiredDocsUploaded}>Review application</Button>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: TOKENS.dark, margin: "0 0 6px" }}>Review your application</h3>
            <p style={{ color: TOKENS.textSecondary, fontSize: 13, margin: "0 0 20px" }}>Please confirm the details below are correct.</p>
            <div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 20, marginBottom: 20 }}>
              {Object.entries(
                persona === "retail"
                  ? { "Loan amount": `${Number(form.amount).toLocaleString("fi-FI")} €`, Term: `${form.term} months`, Purpose: form.purpose.replace("-", " "), Employment: form.employment, "Monthly income": `${Number(form.monthlyIncome).toLocaleString("fi-FI")} €` }
                  : { "Financing amount": `${Number(form.amount).toLocaleString("fi-FI")} €`, "Annual turnover": `${Number(form.turnover).toLocaleString("fi-FI")} €`, Purpose: form.purpose.replace("-", " "), "Entity type": form.entityType, "Contact person": form.contactPerson }
              ).map(([k, v], i, arr) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < arr.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}>
                  <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{k}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, textTransform: "capitalize" }}>{v}</span>
                </div>
              ))}
            </div>
            <div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 20, marginBottom: 20 }}>
              <p style={{ margin: "0 0 10px", fontSize: 13, color: TOKENS.textSecondary, fontWeight: 600 }}>Uploaded documents</p>
              {requiredDocuments.map(({ key, label }, i) => (
                <div key={key} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < requiredDocuments.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}>
                  <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{label}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark }}>{documents[key]?.name || "Missing"}</span>
                </div>
              ))}
            </div>
            <Banner type="info">
              By submitting, you agree to OP Financial Group processing your application. This is a preliminary application — no credit decision is made at this stage.
            </Banner>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 8 }}>
              <Button variant="secondary" onClick={() => setStep(3)}>Edit documents</Button>
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? <><Spinner size={16} /> Submitting...</> : "Submit application"}
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

// ─── MONEY TRANSFER ───
function TransferPage({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const [form, setForm] = useState({
    sourceAccount: data.accounts[0].id,
    beneficiary: "",
    beneficiaryName: "",
    amount: "",
    currency: "EUR",
    reference: "",
    executionDate: new Date().toISOString().split("T")[0],
    ...(persona === "business" ? { approver: "", internalRef: "" } : {}),
  });
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setForm({
      sourceAccount: data.accounts[0].id,
      beneficiary: "", beneficiaryName: "", amount: "", currency: "EUR",
      reference: "", executionDate: new Date().toISOString().split("T")[0],
      ...(persona === "business" ? { approver: "", internalRef: "" } : {}),
    });
    setShowConfirm(false);
    setResult(null);
    setErrors({});
  }, [persona]);

  const set = (key) => (val) => setForm((p) => ({ ...p, [key]: val }));

  const validate = () => {
    const e = {};
    if (!form.beneficiary) e.beneficiary = "Beneficiary IBAN is required";
    if (!form.beneficiaryName) e.beneficiaryName = "Beneficiary name is required";
    if (!form.amount || Number(form.amount) <= 0) e.amount = "Enter a valid amount";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleReview = () => {
    if (!validate()) return;
    setShowConfirm(true);
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await CamundaBFF.startProcess("money-transfer", {
        persona,
        customerId: data.customerId,
        requestType: "money-transfer",
        formData: form,
      });
      setResult(res);
      setShowConfirm(false);
    } catch {
      setResult({ error: true });
      setShowConfirm(false);
    }
    setSubmitting(false);
  };

  if (result && !result.error) {
    return (
      <div style={{ animation: "fadeIn 0.3s ease" }}>
        <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}>
          <Icons.ArrowLeft /> Back to overview
        </button>
        <Card style={{ maxWidth: 560, textAlign: "center", padding: "48px 40px" }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: TOKENS.successBg, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px", color: TOKENS.success }}>
            <Icons.Check />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Transfer submitted</h2>
          <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px", lineHeight: 1.5 }}>
            Your transfer of {Number(form.amount).toLocaleString("fi-FI")} € to {form.beneficiaryName} has been submitted for processing.
          </p>
          <div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 16, marginBottom: 24, textAlign: "left" }}>
            {[
              ["Reference", result.referenceNumber],
              ["Amount", `${Number(form.amount).toLocaleString("fi-FI")} €`],
              ["Beneficiary", form.beneficiaryName],
              ["Execution date", form.executionDate],
            ].map(([k, v], i) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", marginBottom: i < 3 ? 10 : 0 }}>
                <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{k}</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, fontFamily: i === 0 ? TOKENS.fontMono : TOKENS.font }}>{v}</span>
              </div>
            ))}
          </div>
          <Button onClick={() => onNavigate("home")}>Return to overview</Button>
        </Card>
      </div>
    );
  }

  const isLargeAmount = Number(form.amount) > (persona === "retail" ? 5000 : 50000);

  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}>
        <Icons.ArrowLeft /> Back to overview
      </button>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>
        {persona === "retail" ? "Transfer money" : "Business payment"}
      </h1>
      <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 28px" }}>
        {persona === "retail" ? "Send money to another account or recipient." : "Initiate a business payment or transfer."}
      </p>

      {result?.error && <Banner type="error" onClose={() => setResult(null)}>Transfer failed. Please try again.</Banner>}

      <Card style={{ maxWidth: 600 }}>
        <Select label="From account" value={form.sourceAccount} onChange={set("sourceAccount")} options={
          data.accounts.map((a) => ({ value: a.id, label: `${a.name} — ${a.balance} €` }))
        } required />
        <Input label="Beneficiary name" value={form.beneficiaryName} onChange={set("beneficiaryName")} placeholder="e.g. Maria Laaksonen" required error={errors.beneficiaryName} />
        <Input label="Beneficiary IBAN" value={form.beneficiary} onChange={set("beneficiary")} placeholder="FI00 0000 0000 0000 00" required error={errors.beneficiary} />
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 16 }}>
          <Input label="Amount" value={form.amount} onChange={set("amount")} type="number" prefix="€" required error={errors.amount} />
          <Select label="Currency" value={form.currency} onChange={set("currency")} options={[
            { value: "EUR", label: "EUR" }, { value: "SEK", label: "SEK" }, { value: "USD", label: "USD" }, { value: "GBP", label: "GBP" },
          ]} />
        </div>
        {isLargeAmount && (
          <Banner type="warning">
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Icons.AlertTriangle /> Large transfer amount — additional confirmation will be required.
            </div>
          </Banner>
        )}
        <Input label="Reference / message" value={form.reference} onChange={set("reference")} placeholder={persona === "retail" ? "e.g. Rent April 2026" : "e.g. Invoice #INV-2026-0412"} />
        <Input label="Execution date" value={form.executionDate} onChange={set("executionDate")} type="date" />

        {persona === "business" && (
          <>
            <div style={{ borderTop: `1px solid ${TOKENS.borderLight}`, margin: "8px 0 20px", paddingTop: 20 }}>
              <p style={{ fontSize: 12, fontWeight: 600, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.8, margin: "0 0 16px" }}>Business controls</p>
            </div>
            <Input label="Approver (optional)" value={form.approver} onChange={set("approver")} placeholder="e.g. CFO / Finance Manager" />
            <Input label="Internal reference" value={form.internalRef} onChange={set("internalRef")} placeholder="e.g. PO-2026-0412" />
          </>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 8 }}>
          <Button variant="secondary" onClick={() => onNavigate("home")}>Cancel</Button>
          <Button onClick={handleReview}>Review transfer</Button>
        </div>
      </Card>

      {/* Confirmation Modal */}
      <Modal open={showConfirm} onClose={() => setShowConfirm(false)} title="Confirm transfer">
        <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 20px" }}>Please review and confirm the transfer details below.</p>
        <div style={{ background: TOKENS.bg, borderRadius: TOKENS.radiusSm, padding: 20, marginBottom: 20 }}>
          {[
            ["From", data.accounts.find((a) => a.id === form.sourceAccount)?.name],
            ["To", `${form.beneficiaryName} (${form.beneficiary})`],
            ["Amount", `${Number(form.amount).toLocaleString("fi-FI")} ${form.currency}`],
            ["Reference", form.reference || "—"],
            ["Date", form.executionDate],
            ...(persona === "business" && form.approver ? [["Approver", form.approver]] : []),
          ].map(([k, v], i, arr) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < arr.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none" }}>
              <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{k}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, textAlign: "right", maxWidth: "60%" }}>{v}</span>
            </div>
          ))}
        </div>
        {isLargeAmount && <Banner type="warning"><Icons.AlertTriangle /> This is a large transfer. Please confirm carefully.</Banner>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
          <Button variant="secondary" onClick={() => setShowConfirm(false)}>Cancel</Button>
          <Button variant="navy" onClick={handleSubmit} disabled={submitting}>
            {submitting ? <><Spinner size={16} /> Processing...</> : "Confirm & send"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

// ─── REQUEST STATUS PAGE ───
function RequestsPage({ persona, onNavigate }) {
  const data = MOCK_DATA[persona];
  const { requests, loading } = useRequests(data.customerId);
  return (
    <div style={{ animation: "fadeIn 0.3s ease" }}>
      <button onClick={() => onNavigate("home")} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", color: TOKENS.textSecondary, cursor: "pointer", padding: 0, marginBottom: 24, fontSize: 14, fontFamily: TOKENS.font, fontWeight: 500 }}>
        <Icons.ArrowLeft /> Back to overview
      </button>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: TOKENS.dark, margin: "0 0 4px" }}>Your requests</h1>
      <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 28px" }}>
        Track the status of all your submitted requests and applications.
      </p>

      <Card style={{ padding: 0, overflow: "hidden" }}>
        {/* Table header */}
        <div style={{ display: "grid", gridTemplateColumns: "140px 1fr 120px 120px 140px", padding: "14px 24px", background: TOKENS.bg, borderBottom: `1px solid ${TOKENS.border}`, fontSize: 12, fontWeight: 700, color: TOKENS.textSecondary, textTransform: "uppercase", letterSpacing: 0.6 }}>
          <span>Reference</span><span>Type</span><span>Amount</span><span>Date</span><span>Status</span>
        </div>
        {loading ? (
          <div style={{ padding: 40, textAlign: "center", color: TOKENS.textMuted }}><Spinner /> Loading requests...</div>
        ) : requests.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: TOKENS.textMuted, fontSize: 13 }}>No requests found.</div>
        ) : requests.map((req, i) => (
          <div key={req.id} style={{ display: "grid", gridTemplateColumns: "140px 1fr 120px 120px 140px", padding: "16px 24px", borderBottom: i < requests.length - 1 ? `1px solid ${TOKENS.borderLight}` : "none", alignItems: "center" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.dark, fontFamily: TOKENS.fontMono }}>{req.id}</span>
            <span style={{ fontSize: 14, color: TOKENS.text }}>{req.type}</span>
            <span style={{ fontSize: 13, color: TOKENS.text, fontFamily: TOKENS.fontMono }}>{req.amount || "—"}</span>
            <span style={{ fontSize: 13, color: TOKENS.textSecondary }}>{req.date}</span>
            <StatusPill status={req.status} />
          </div>
        ))}
      </Card>

      <p style={{ color: TOKENS.textMuted, fontSize: 12, marginTop: 16, display: "flex", alignItems: "center", gap: 6 }}>
        <Icons.Clock /> Status updates are provided by OP Financial Group process management. Statuses refresh automatically.
      </p>
    </div>
  );
}

// ─── LOGIN SCREEN ───
function LoginScreen({ onLogin }) {
  const [loading, setLoading] = useState(false);
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: `linear-gradient(160deg, ${TOKENS.navy} 0%, #001845 60%, ${TOKENS.dark} 100%)`, fontFamily: TOKENS.font, padding: 24 }}>
      <div style={{ textAlign: "center", marginBottom: 40 }}>
        <div style={{ width: 64, height: 64, borderRadius: 16, background: TOKENS.orange, display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
          <span style={{ color: TOKENS.white, fontWeight: 800, fontSize: 24 }}>OP</span>
        </div>
        <h1 style={{ color: TOKENS.white, fontSize: 28, fontWeight: 700, margin: "0 0 8px", letterSpacing: -0.5 }}>OP Financial Group</h1>
        <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 15 }}>Secure customer portal</p>
      </div>
      <div style={{ background: TOKENS.white, borderRadius: TOKENS.radiusLg, padding: 40, width: "100%", maxWidth: 400, boxShadow: TOKENS.shadowLg }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: TOKENS.dark, margin: "0 0 8px" }}>Sign in</h2>
        <p style={{ color: TOKENS.textSecondary, fontSize: 14, margin: "0 0 24px" }}>Access your accounts and services</p>
        <Input label="User ID" value="elina.virtanen" onChange={() => {}} placeholder="Enter your user ID" />
        <Input label="Password" value="••••••••••" onChange={() => {}} type="password" />
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 24, color: TOKENS.textMuted, fontSize: 12 }}>
          <Icons.Shield />
          <span>256-bit encrypted connection</span>
        </div>
        <Button
          style={{ width: "100%" }}
          size="lg"
          disabled={loading}
          onClick={() => { setLoading(true); setTimeout(() => onLogin(), 1000); }}
        >
          {loading ? <><Spinner size={16} /> Authenticating...</> : "Sign in securely"}
        </Button>
      </div>
      <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, marginTop: 32 }}>
        Demo portal · Camunda 8 Task Application · Not connected to real banking systems
      </p>
    </div>
  );
}

// ─── MAIN APP ───
export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [persona, setPersona] = useState("retail");
  const [page, setPage] = useState("home");

  const navigate = useCallback((p) => {
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  if (!loggedIn) {
    return (
      <>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;0,9..40,800&family=JetBrains+Mono:wght@400;500;600&display=swap');
          * { margin: 0; padding: 0; box-sizing: border-box; }
          @keyframes spin { to { transform: rotate(360deg); } }
          @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        `}</style>
        <LoginScreen onLogin={() => setLoggedIn(true)} />
      </>
    );
  }

  const renderPage = () => {
    switch (page) {
      case "home": return <HomePage persona={persona} onNavigate={navigate} />;
      case "details": return <DetailsPage persona={persona} onNavigate={navigate} />;
      case "loan": return <LoanPage persona={persona} onNavigate={navigate} />;
      case "transfer": return <TransferPage persona={persona} onNavigate={navigate} />;
      case "requests": return <RequestsPage persona={persona} onNavigate={navigate} />;
      default: return <HomePage persona={persona} onNavigate={navigate} />;
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;0,9..40,800&family=JetBrains+Mono:wght@400;500;600&display=swap');
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { background: ${TOKENS.bg}; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        ::selection { background: ${TOKENS.orangeLight}; color: ${TOKENS.orange}; }
        input::-webkit-outer-spin-button, input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        input[type=number] { -moz-appearance: textfield; }
      `}</style>
      <div style={{ fontFamily: TOKENS.font, color: TOKENS.text, minHeight: "100vh", background: TOKENS.bg }}>
        <Header persona={persona} onPersonaSwitch={setPersona} onNavigate={navigate} currentPage={page} />
        <main style={{ maxWidth: 1200, margin: "0 auto", padding: "32px 24px 64px" }}>
          {renderPage()}
        </main>
        <footer style={{ borderTop: `1px solid ${TOKENS.border}`, padding: "20px 24px", textAlign: "center", fontSize: 12, color: TOKENS.textMuted }}>
          OP Financial Group · Customer Portal · Powered by Camunda 8 Process Orchestration · Demo Environment
        </footer>
      </div>
    </>
  );
}
