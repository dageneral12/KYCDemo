/**
 * OP Financial Group — Mock External Services API
 *
 * A single Express server simulating all external APIs that the BPMN
 * processes and job workers call. Run this alongside the BFF and Camunda
 * to test end-to-end flows without real external dependencies.
 *
 * Covers 15 API endpoint groups mapped to the 44 service task types
 * across the 10 BPMN process definitions.
 *
 * Usage:
 *   npm install
 *   npm start          → http://localhost:4000
 *   npm run dev        → with hot reload
 *
 * All responses include realistic delays (50-500ms) to simulate
 * real network calls. Set FAST_MODE=true to disable delays.
 */

import express from "express";
import cors from "cors";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
app.use(cors());
app.use(express.json());

const PORT = parseInt(process.env.PORT || "4000", 10);
const FAST = process.env.FAST_MODE === "true";

// ─── Helpers ───
const delay = (ms) => FAST ? Promise.resolve() : new Promise(r => setTimeout(r, ms));
const rid = () => crypto.randomUUID().substring(0, 8);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const ts = () => new Date().toISOString();
const chance = (pct) => Math.random() * 100 < pct;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-memory store for business account onboarding submissions.
const BUSINESS_ACCOUNT_REGISTRATIONS = [];

// B2B onboarding sample payloads loaded from JSON file.
// Prefer a stable filename, but also support legacy local naming and env override.
const B2B_SAMPLE_PAYLOADS_CANDIDATES = [
  process.env.B2B_SAMPLE_PAYLOADS_PATH,
  path.join(__dirname, "b2b-onboarding-sample-payloads.json"),
  path.join(__dirname, "b2b-onboarding-sample-payloads (2).json"),
].filter(Boolean);

let B2B_SAMPLE_PAYLOADS_PATH = null;
let B2B_SAMPLE_PAYLOADS = null;

for (const candidatePath of B2B_SAMPLE_PAYLOADS_CANDIDATES) {
  try {
    const raw = fs.readFileSync(candidatePath, "utf8");
    B2B_SAMPLE_PAYLOADS = JSON.parse(raw);
    B2B_SAMPLE_PAYLOADS_PATH = candidatePath;
    break;
  } catch {
    // Try next candidate path.
  }
}

if (!B2B_SAMPLE_PAYLOADS) {
  console.warn(
    "[B2B payloads] Could not load sample payload JSON from any candidate:",
    B2B_SAMPLE_PAYLOADS_CANDIDATES.join(", "),
  );
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function requireB2bPayloads(res) {
  if (!B2B_SAMPLE_PAYLOADS) {
    res.status(500).json({
      error: "B2B_PAYLOADS_UNAVAILABLE",
      message: "B2B sample payload file could not be loaded",
      path: B2B_SAMPLE_PAYLOADS_PATH,
      candidates: B2B_SAMPLE_PAYLOADS_CANDIDATES,
    });
    return null;
  }
  return B2B_SAMPLE_PAYLOADS;
}

function norm(value) {
  return String(value || "").trim().toLowerCase();
}

function sameText(a, b) {
  return norm(a) === norm(b);
}

// ─── Mock data pools ───
const FINNISH_NAMES = ["Elina Virtanen","Markus Korhonen","Liisa Korhonen","Ari Mäkinen","Juhani Peltonen","Kaisa Nieminen","Mikko Virtanen","Päivi Laaksonen","Henrik Lund","Sanna Toivonen"];
const COMPANIES = ["Nordic Solutions Oy","Tekniikka Partners Oy","Suomi Digital Oy","Helsinki Tech Ltd","Finno Consulting Oy"];
const ADDRESSES = ["Mannerheimintie 14 B 23, 00100 Helsinki","Aleksanterinkatu 52, 00100 Helsinki","Hämeenkatu 12, 33100 Tampere","Kauppakatu 8, 40100 Jyväskylä"];

const STATIC_CUSTOMERS = {
  "FI-100234567": {
    customerId: "FI-100234567",
    persona: "retail",
    name: "Elina Virtanen",
    email: "elina.virtanen@email.fi",
    phone: "+358 40 123 4567",
    address: "Mannerheimintie 14 B 23, 00100 Helsinki",
    language: "Finnish",
    dateOfBirth: "1988-03-15",
    nationality: "FI",
    accountOpenDate: "2019-06-01",
    kycStatus: "CURRENT",
    previousComplianceFlags: 0,
    riskRating: "LOW",
  },
  "FI-BIZ-00456789": {
    customerId: "FI-BIZ-00456789",
    persona: "business",
    name: "Nordic Solutions Oy",
    contactPerson: "Markus Korhonen",
    email: "markus.korhonen@nordicsolutions.fi",
    phone: "+358 50 987 6543",
    address: "Aleksanterinkatu 52, 00100 Helsinki",
    language: "Finnish",
    businessId: "2876543-2",
    vatId: "FI28765432",
    registrationDate: "2022-03-15",
    entityType: "limited-company",
    accountOpenDate: "2019-06-01",
    kycStatus: "CURRENT",
    previousComplianceFlags: 0,
    riskRating: "MEDIUM",
  },
};

function buildGeneratedCustomer(customerId) {
  const isBusiness = customerId.includes("BIZ");

  return {
    customerId,
    persona: isBusiness ? "business" : "retail",
    name: isBusiness ? pick(COMPANIES) : pick(FINNISH_NAMES),
    ...(isBusiness ? {
      contactPerson: pick(FINNISH_NAMES),
      businessId: `${Math.floor(1000000 + Math.random() * 9000000)}-${Math.floor(Math.random() * 9)}`,
      vatId: `FI${Math.floor(10000000 + Math.random() * 90000000)}`,
      registrationDate: "2022-03-15",
      entityType: "limited-company",
    } : {
      dateOfBirth: "1988-03-15",
      nationality: "FI",
    }),
    email: `${customerId.toLowerCase().replace(/[^a-z0-9]/g, "")}@email.fi`,
    phone: `+358 ${40 + Math.floor(Math.random() * 10)} ${Math.floor(1000000 + Math.random() * 9000000)}`,
    address: pick(ADDRESSES),
    accountOpenDate: "2019-06-01",
    kycStatus: pick(["CURRENT", "CURRENT", "CURRENT", "DUE_REFRESH"]),
    previousComplianceFlags: chance(20) ? 1 : 0,
    riskRating: pick(["LOW", "LOW", "MEDIUM", "MEDIUM", "HIGH"]),
  };
}

// ═══════════════════════════════════════════════════════════════
// 1. CUSTOMER PROFILE SERVICE
//    Used by: fetch-customer-profile
// ═══════════════════════════════════════════════════════════════
app.get("/api/customers/:customerId", async (req, res) => {
  await delay(80 + Math.random() * 120);
  const customerId = (req.params.customerId || "").trim().toUpperCase();
  res.json(STATIC_CUSTOMERS[customerId] ?? buildGeneratedCustomer(customerId));
});

// ═══════════════════════════════════════════════════════════════
// 2. TRANSACTION HISTORY SERVICE
//    Used by: fetch-transaction-history, analyze-transaction-patterns
// ═══════════════════════════════════════════════════════════════
app.get("/api/customers/:customerId/transactions", async (req, res) => {
  await delay(100 + Math.random() * 200);
  const count = 10 + Math.floor(Math.random() * 20);
  const transactions = Array.from({ length: count }, (_, i) => ({
    transactionId: `TXN-${rid()}`,
    date: new Date(Date.now() - i * 86400000 * (1 + Math.random())).toISOString(),
    amount: Math.round((50 + Math.random() * 5000) * 100) / 100,
    currency: "EUR",
    type: pick(["CREDIT", "DEBIT", "DEBIT", "DEBIT"]),
    counterparty: pick(["K-Citymarket", "Reaktor Oy", "HSL", "Spotify", "Wärtsilä", "ABB Finland", "Tieto Oyj", "Unknown Entity GmbH"]),
    country: pick(["FI", "FI", "FI", "DE", "SE", "EE", "MT"]),
  }));

  const velocityAnomaly = chance(15);
  const roundAmountPattern = chance(10);

  res.json({
    customerId: req.params.customerId,
    transactions,
    summary: {
      totalTransactions: count,
      avgMonthlyVolume: Math.round(2500 + Math.random() * 3000),
      maxSingleTransaction: Math.max(...transactions.map(t => t.amount)),
      uniqueCounterparties: new Set(transactions.map(t => t.counterparty)).size,
      uniqueCountries: [...new Set(transactions.map(t => t.country))],
    },
    anomalyFlags: {
      velocityAnomaly,
      roundAmountPattern,
      unusualCounterparty: chance(10),
      structuringPattern: chance(8),
    },
  });
});

app.post("/api/transactions/analyze", async (req, res) => {
  await delay(200 + Math.random() * 300);
  res.json({
    analysisId: `ANA-${rid()}`,
    customerId: req.body.customerId,
    anomalyFlags: {
      velocityAnomaly: chance(15),
      structuringPattern: chance(10),
      roundAmountPattern: chance(8),
      unusualCounterparty: chance(12),
    },
    transactionSummary: "30-day analysis: 24 transactions totaling €12,450. No structuring detected. 1 transaction to new jurisdiction (DE).",
    velocityMetrics: { daily: 1.2, weekly: 6.8, peakDay: "2026-04-14", peakAmount: 4500 },
    timestamp: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 3. SANCTIONS SCREENING SERVICE
//    Used by: call-sanctions-api
// ═══════════════════════════════════════════════════════════════
app.post("/api/screening/sanctions", async (req, res) => {
  await delay(300 + Math.random() * 500);
  const customerName = req.body.customerName || req.body.beneficiaryName || "Unknown";

  if (sameText(customerName, "Sabre Dunder Mifflin Ltd") && sameText(req.body.beneficiaryCountry, "GB")) {
    return res.json({
      screeningId: "SCR-sdm-co-001",
      provider: "MockScreeningProvider",
      screenedName: "Sabre Dunder Mifflin Ltd",
      timestamp: "2026-04-23T10:31:00Z",
      outcome: "CLEAR",
      matchCount: 0,
      matches: [],
    });
  }

  if (sameText(customerName, "Dwight Kurt Schrute III") && sameText(req.body.beneficiaryCountry, "Afghan")) {
    return res.json({
      screeningId: "SCR-dks-001",
      provider: "MockScreeningProvider",
      screenedName: "Dwight Kurt Schrute III",
      timestamp: "2026-04-23T10:31:02Z",
      outcome: "HIT",
      matchCount: 1,
      matches: [{
        listName: "EU Consolidated Sanctions",
        matchedName: "Dwight Kurt Schrute III",
        matchScore: 0.93,
        listEntryId: "ENTRY-dks-001",
        listDate: "2024-06-15",
        reason: "Potential sanctions list match requiring manual review",
      }],
    });
  }

  if (sameText(customerName, "James Duncan Halpert") && sameText(req.body.beneficiaryCountry, "American")) {
    return res.json({
      screeningId: "SCR-jdh-001",
      provider: "MockScreeningProvider",
      screenedName: "James Duncan Halpert",
      timestamp: "2026-04-23T10:31:04Z",
      outcome: "CLEAR",
      matchCount: 0,
      matches: [],
    });
  }

  const hasHit = chance(12);
  res.json({
    screeningId: `SCR-${rid()}`,
    provider: "MockScreeningProvider",
    screenedName: customerName,
    timestamp: ts(),
    outcome: hasHit ? "HIT" : "CLEAR",
    matchCount: hasHit ? 1 : 0,
    matches: hasHit ? [{
      listName: pick(["EU Consolidated Sanctions", "UN Security Council", "OFAC SDN"]),
      matchedName: req.body.customerName || "Similar Name",
      matchScore: 0.72 + Math.random() * 0.25,
      listEntryId: `ENTRY-${rid()}`,
      listDate: "2024-06-15",
      reason: "Designated pursuant to EU Regulation 269/2014",
    }] : [],
  });
});

// ═══════════════════════════════════════════════════════════════
// 4. PEP SCREENING SERVICE
//    Used by: call-pep-screening-api
// ═══════════════════════════════════════════════════════════════
app.post("/api/screening/pep", async (req, res) => {
  await delay(200 + Math.random() * 300);
  if (sameText(req.body.customerName, "Dwight Kurt Schrute III")) {
    return res.json({
      screeningId: "PEP-dks-001",
      screenedName: "Dwight Kurt Schrute III",
      timestamp: "2026-04-23T10:31:10Z",
      outcome: "HIT",
      matches: [{
        name: "Dwight K. Schrute",
        position: "Former Deputy Provincial Council Member",
        country: "AF",
        level: "REGIONAL",
        since: "2012-06-01",
        source: "World-Check",
      }],
    });
  }

  if (sameText(req.body.customerName, "James Duncan Halpert")) {
    return res.json({
      screeningId: "PEP-jdh-001",
      screenedName: "James Duncan Halpert",
      timestamp: "2026-04-23T10:31:12Z",
      outcome: "CLEAR",
      matches: [],
    });
  }

  const hasHit = chance(8);
  res.json({
    screeningId: `PEP-${rid()}`,
    screenedName: req.body.customerName || "Unknown",
    timestamp: ts(),
    outcome: hasHit ? "HIT" : "CLEAR",
    matches: hasHit ? [{
      name: req.body.customerName || "Similar Name",
      position: pick(["Member of Parliament", "Former Minister of Finance", "Municipal Council Member"]),
      country: pick(["FI", "SE", "EE"]),
      level: pick(["NATIONAL", "REGIONAL"]),
      since: "2020-01-15",
      source: "World-Check",
    }] : [],
  });
});

// ═══════════════════════════════════════════════════════════════
// 5. ADVERSE MEDIA SCREENING SERVICE
//    Used by: call-adverse-media-api
// ═══════════════════════════════════════════════════════════════
app.post("/api/screening/adverse-media", async (req, res) => {
  await delay(250 + Math.random() * 400);
  if (sameText(req.body.customerName, "Sabre Dunder Mifflin Ltd")) {
    return res.json({
      screeningId: "AM-sdm-001",
      screenedName: "Sabre Dunder Mifflin Ltd",
      timestamp: "2026-04-23T10:31:20Z",
      outcome: "CLEAR",
      articles: [],
    });
  }

  if (sameText(req.body.customerName, "Dwight Kurt Schrute III")) {
    return res.json({
      screeningId: "AM-dks-001",
      screenedName: "Dwight Kurt Schrute III",
      timestamp: "2026-04-23T10:31:22Z",
      outcome: "HIT",
      articles: [{
        title: "Scranton businessman fined over unauthorized bear deterrent system",
        source: "Scranton Times-Tribune",
        date: "2024-08-12",
        summary: "Dwight Schrute, owner of Schrute Farms, was fined $2,500 by the Pennsylvania Game Commission over an unauthorized bear deterrent system. No criminal charges filed.",
        severity: "LOW",
        url: "https://example.com/scranton-times/bear-deterrent-2024",
      }],
    });
  }

  if (sameText(req.body.customerName, "James Duncan Halpert")) {
    return res.json({
      screeningId: "AM-jdh-001",
      screenedName: "James Duncan Halpert",
      timestamp: "2026-04-23T10:31:24Z",
      outcome: "CLEAR",
      articles: [],
    });
  }

  const hasHit = chance(10);
  res.json({
    screeningId: `AM-${rid()}`,
    screenedName: req.body.customerName || "Unknown",
    timestamp: ts(),
    outcome: hasHit ? "HIT" : "CLEAR",
    articles: hasHit ? [{
      title: `Investigation into ${req.body.customerName || "entity"} financial dealings`,
      source: pick(["Helsingin Sanomat", "Kauppalehti", "YLE News"]),
      date: "2025-11-20",
      summary: "Article describes regulatory inquiry into financial transactions. No charges filed.",
      severity: pick(["LOW", "MEDIUM"]),
      url: "https://example.com/article-123",
    }] : [],
  });
});

// ═══════════════════════════════════════════════════════════════
// 6. TRADE REGISTER SERVICE (PRH)
//    Used by: query-trade-register
// ═══════════════════════════════════════════════════════════════
app.get("/api/registry/company/:businessId", async (req, res) => {
  await delay(150 + Math.random() * 200);
  if (sameText(req.params.businessId, "14876523")) {
    return res.json({
      businessId: "14876523",
      companyName: "SABRE DUNDER MIFFLIN LTD",
      registrationDate: "2024-03-15",
      status: "Active",
      registeredAddress: "Sabre House, 42 Brunel Way, Slough Trading Estate, Slough, Berkshire SL1 1XP",
      registeredTurnover: 2384650,
      directors: [
        { name: "SCHRUTE, Dwight Kurt", role: "Director", since: "2024-03-15" },
        { name: "HALPERT, James Duncan", role: "Director", since: "2024-03-15" },
      ],
      beneficialOwners: [
        { name: "Dwight Kurt Schrute III", ownership: "60%", since: "2024-03-15" },
        { name: "James Duncan Halpert", ownership: "40%", since: "2024-03-15" },
      ],
      source: "Companies House (UK)",
      fetchedAt: "2026-04-23T10:32:00Z",
    });
  }

  const turnoverDelta = chance(25) ? 0.7 : 1.0; // 25% chance of discrepancy
  res.json({
    businessId: req.params.businessId,
    companyName: pick(COMPANIES),
    registrationDate: `${2020 + Math.floor(Math.random() * 5)}-${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}-15`,
    status: pick(["Active", "Active", "Active", "Dissolved"]),
    registeredAddress: pick(ADDRESSES),
    registeredTurnover: Math.round(1800000 * turnoverDelta),
    directors: [
      { name: pick(FINNISH_NAMES), role: "CEO", since: "2022-01-01" },
      { name: pick(FINNISH_NAMES), role: "Board Member", since: "2022-06-15" },
    ],
    beneficialOwners: [
      { name: pick(FINNISH_NAMES), ownership: "100%", since: "2022-01-01" },
    ],
    source: "Finnish Patent and Registration Office (PRH)",
    fetchedAt: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 7. CREDIT BUREAU SERVICE
//    Used by: run-credit-assessment, query-credit-bureau
// ═══════════════════════════════════════════════════════════════
app.post("/api/credit/assessment", async (req, res) => {
  await delay(200 + Math.random() * 300);
  if (sameText(req.body.customerId, "OFFICER-DKS-III") && Number(req.body.amount) === 150000) {
    return res.json({
      assessmentId: "CRD-dks-001",
      customerId: "OFFICER-DKS-III",
      creditScore: 628,
      creditGrade: "C",
      existingObligations: [
        { type: "Agricultural Loan", balance: 42300, monthlyPayment: 1150, lender: "First National Community Bank" },
        { type: "Vehicle Loan", balance: 14200, monthlyPayment: 680, lender: "Ally Financial" },
        { type: "Personal Guarantee", balance: 200000, monthlyPayment: 0, lender: "Barclays Bank PLC" },
      ],
      debtRatio: 42,
      paymentHistory: { onTime: 91, late: 4, defaults: 0 },
      source: "Experian / TransUnion",
      timestamp: "2026-04-23T10:33:00Z",
    });
  }

  if (sameText(req.body.customerId, "OFFICER-JDH") && Number(req.body.amount) === 150000) {
    return res.json({
      assessmentId: "CRD-jdh-001",
      customerId: "OFFICER-JDH",
      creditScore: 762,
      creditGrade: "A",
      existingObligations: [
        { type: "Mortgage", balance: 248000, monthlyPayment: 1850, lender: "Fidelity Bank" },
        { type: "Auto Loan", balance: 8400, monthlyPayment: 520, lender: "Toyota Financial Services" },
      ],
      debtRatio: 28,
      paymentHistory: { onTime: 100, late: 0, defaults: 0 },
      source: "Experian / TransUnion",
      timestamp: "2026-04-23T10:33:02Z",
    });
  }

  const score = 350 + Math.floor(Math.random() * 500);
  res.json({
    assessmentId: `CRD-${rid()}`,
    customerId: req.body.customerId,
    creditScore: score,
    creditGrade: score >= 700 ? "A" : score >= 600 ? "B" : score >= 500 ? "C" : "D",
    existingObligations: [
      { type: "Mortgage", balance: 180000, monthlyPayment: 850, lender: "Nordea" },
      ...(chance(40) ? [{ type: "Car Loan", balance: 8500, monthlyPayment: 250, lender: "OP" }] : []),
    ],
    debtRatio: 25 + Math.floor(Math.random() * 30),
    paymentHistory: { onTime: 95 + Math.floor(Math.random() * 5), late: Math.floor(Math.random() * 3), defaults: 0 },
    source: "Suomen Asiakastieto",
    timestamp: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 8. IDENTITY & ADDRESS VERIFICATION SERVICE
//    Used by: verify-customer-identity
// ═══════════════════════════════════════════════════════════════
app.post("/api/verification/identity", async (req, res) => {
  await delay(300 + Math.random() * 400);
  if (sameText(req.body.customerId, "OFFICER-DKS-III") && sameText(req.body.type, "identity")) {
    return res.json({
      verificationId: "VER-dks-id-001",
      customerId: "OFFICER-DKS-III",
      verificationType: "identity",
      result: "FAILED",
      confidence: 0.35,
      details: {
        addressMatch: true,
        nameMatch: true,
        documentValid: false,
        reason: "Identity document (Afghan passport AF-0098712) expired on 2023-06-09. Cannot be accepted as valid proof of identity.",
      },
      provider: "Signicat",
      timestamp: "2026-04-23T10:34:00Z",
    });
  }

  if (sameText(req.body.customerId, "OFFICER-DKS-III") && sameText(req.body.type, "address")) {
    return res.json({
      verificationId: "VER-dks-addr-001",
      customerId: "OFFICER-DKS-III",
      verificationType: "address",
      result: "PASSED",
      confidence: 0.94,
      details: {
        addressMatch: true,
        nameMatch: true,
        documentValid: true,
      },
      provider: "Signicat",
      timestamp: "2026-04-23T10:34:02Z",
    });
  }

  if (sameText(req.body.customerId, "OFFICER-JDH") && sameText(req.body.type, "identity")) {
    return res.json({
      verificationId: "VER-jdh-id-001",
      customerId: "OFFICER-JDH",
      verificationType: "identity",
      result: "PASSED",
      confidence: 0.97,
      details: {
        addressMatch: true,
        nameMatch: true,
        documentValid: true,
      },
      provider: "Signicat",
      timestamp: "2026-04-23T10:34:04Z",
    });
  }

  if (sameText(req.body.customerId, "OFFICER-JDH") && sameText(req.body.type, "address")) {
    return res.json({
      verificationId: "VER-jdh-addr-001",
      customerId: "OFFICER-JDH",
      verificationType: "address",
      result: "PASSED",
      confidence: 0.96,
      details: {
        addressMatch: true,
        nameMatch: true,
        documentValid: true,
      },
      provider: "Signicat",
      timestamp: "2026-04-23T10:34:06Z",
    });
  }

  const passed = chance(85);
  res.json({
    verificationId: `VER-${rid()}`,
    customerId: req.body.customerId,
    verificationType: req.body.type || "address",
    result: passed ? "PASSED" : "FAILED",
    confidence: passed ? 0.92 + Math.random() * 0.08 : 0.3 + Math.random() * 0.3,
    details: passed
      ? { addressMatch: true, nameMatch: true, documentValid: true }
      : { addressMatch: false, nameMatch: true, reason: "Address could not be verified against postal registry" },
    provider: "Signicat",
    timestamp: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 9. DOCUMENT AI / EXTRACTION SERVICE
//    Used by: ai-document-extraction
// ═══════════════════════════════════════════════════════════════
app.post("/api/ai/extract-document", async (req, res) => {
  await delay(500 + Math.random() * 800);
  if (sameText(req.body.documentType, "proof_of_identity")
    && sameText(req.body.documentUrl, "https://storage.example.com/uploads/dwight-schrute-passport.pdf")
    && sameText(req.body.customerId, "OFFICER-DKS-III")) {
    return res.json({
      extractionId: "EXT-dks-passport",
      documentType: "proof_of_identity",
      extractedFields: {
        fullName: "DWIGHT KURT SCHRUTE III",
        dateOfBirth: "1970-01-20",
        documentNumber: "AF-0098712",
        expiryDate: "2023-06-09",
        issuingCountry: "AF",
      },
      fieldConfidences: {
        fullName: 0.96,
        dateOfBirth: 0.94,
        documentNumber: 0.93,
        expiryDate: 0.97,
        issuingCountry: 0.99,
      },
      overallConfidence: 0.95,
      validationFlags: ["document_expired"],
      isValid: false,
      modelVersion: "document-ai-v2.1",
      timestamp: "2026-04-23T10:35:00Z",
    });
  }

  if (sameText(req.body.documentType, "proof_of_identity")
    && sameText(req.body.documentUrl, "https://storage.example.com/uploads/james-halpert-passport.pdf")
    && sameText(req.body.customerId, "OFFICER-JDH")) {
    return res.json({
      extractionId: "EXT-jdh-passport",
      documentType: "proof_of_identity",
      extractedFields: {
        fullName: "JAMES DUNCAN HALPERT",
        dateOfBirth: "1978-10-01",
        documentNumber: "562847391",
        expiryDate: "2032-03-14",
        issuingCountry: "US",
      },
      fieldConfidences: {
        fullName: 0.98,
        dateOfBirth: 0.96,
        documentNumber: 0.97,
        expiryDate: 0.95,
        issuingCountry: 0.99,
      },
      overallConfidence: 0.97,
      validationFlags: [],
      isValid: true,
      modelVersion: "document-ai-v2.1",
      timestamp: "2026-04-23T10:35:02Z",
    });
  }

  if (sameText(req.body.documentType, "proof_of_address")
    && sameText(req.body.documentUrl, "https://storage.example.com/uploads/dwight-schrute-electricity-bill.pdf")
    && sameText(req.body.customerId, "OFFICER-DKS-III")) {
    return res.json({
      extractionId: "EXT-dks-address",
      documentType: "proof_of_address",
      extractedFields: {
        fullName: "Dwight K. Schrute III",
        addressLine1: "Schrute Farms, 1812 Rural Route 6",
        city: "Scranton",
        postalCode: "18504",
        date: "2026-03-15",
        issuer: "PPL Electric Utilities",
      },
      fieldConfidences: {
        fullName: 0.95,
        addressLine1: 0.92,
        city: 0.98,
        postalCode: 0.97,
        date: 0.99,
        issuer: 0.99,
      },
      overallConfidence: 0.96,
      validationFlags: [],
      isValid: true,
      modelVersion: "document-ai-v2.1",
      timestamp: "2026-04-23T10:35:04Z",
    });
  }

  if (sameText(req.body.documentType, "proof_of_address")
    && sameText(req.body.documentUrl, "https://storage.example.com/uploads/james-halpert-electricity-bill.pdf")
    && sameText(req.body.customerId, "OFFICER-JDH")) {
    return res.json({
      extractionId: "EXT-jdh-address",
      documentType: "proof_of_address",
      extractedFields: {
        fullName: "James D. Halpert",
        addressLine1: "126 Kellum Court",
        city: "Scranton",
        postalCode: "18503",
        date: "2026-03-15",
        issuer: "PPL Electric Utilities",
      },
      fieldConfidences: {
        fullName: 0.97,
        addressLine1: 0.96,
        city: 0.99,
        postalCode: 0.98,
        date: 0.99,
        issuer: 0.99,
      },
      overallConfidence: 0.98,
      validationFlags: [],
      isValid: true,
      modelVersion: "document-ai-v2.1",
      timestamp: "2026-04-23T10:35:06Z",
    });
  }

  if (sameText(req.body.documentType, "financial_statements")
    && sameText(req.body.documentUrl, "https://storage.example.com/uploads/sabre-dunder-mifflin-annual-report-2025.pdf")
    && sameText(req.body.customerId, "FI-BIZ-SDM-14876523")) {
    return res.json({
      extractionId: "EXT-sdm-financials",
      documentType: "financial_statements",
      extractedFields: {
        companyName: "Sabre Dunder Mifflin Ltd",
        revenue: 2384650,
        expenses: 2082162,
        netIncome: 212803,
        fiscalYear: "2025",
      },
      fieldConfidences: {
        companyName: 0.98,
        revenue: 0.94,
        expenses: 0.91,
        netIncome: 0.93,
        fiscalYear: 0.99,
      },
      overallConfidence: 0.95,
      validationFlags: [],
      isValid: true,
      modelVersion: "document-ai-v2.1",
      timestamp: "2026-04-23T10:35:08Z",
    });
  }

  const docType = req.body.documentType || "proof_of_identity";
  const confidence = 0.7 + Math.random() * 0.3;
  const fields = {
    proof_of_identity: { fullName: "Elina Virtanen", dateOfBirth: "1988-03-15", documentNumber: "FI-PP-12345678", expiryDate: "2029-06-20", issuingCountry: "FI" },
    proof_of_address: { name: "Elina Virtanen", addressLine1: "Mannerheimintie 14 B 23", city: "Helsinki", postalCode: "00100", date: "2026-03-01", issuer: "Helsinki Energia" },
    financial_statements: { companyName: "Nordic Solutions Oy", revenue: 2400000, expenses: 2100000, netIncome: 300000, fiscalYear: "2025" },
    source_of_funds: { origin: "Employment salary", employer: "Reaktor Oy", annualAmount: 51000 },
  };

  res.json({
    extractionId: `EXT-${rid()}`,
    documentType: docType,
    extractedFields: fields[docType] || fields.proof_of_identity,
    fieldConfidences: Object.fromEntries(Object.keys(fields[docType] || fields.proof_of_identity).map(k => [k, Math.max(0.65, confidence - Math.random() * 0.15)])),
    overallConfidence: confidence,
    validationFlags: confidence < 0.85 ? ["low_confidence_extraction"] : [],
    isValid: confidence >= 0.85,
    modelVersion: "document-ai-v2.1",
    timestamp: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 10. AI SERVICES (summary, inconsistency, case summary)
//     Used by: ai-customer-context-summary,
//              ai-inconsistency-detection,
//              ai-generate-case-summary
// ═══════════════════════════════════════════════════════════════
app.post("/api/ai/customer-summary", async (req, res) => {
  await delay(400 + Math.random() * 600);
  if (sameText(req.body.customerId, "FI-BIZ-SDM-14876523")
    && sameText(req.body.persona, "business")
    && sameText(req.body.requestType, "b2b-onboarding")
    && sameText(req.body.riskLevel, "HIGH")
    && Number(req.body.riskScore) === 72) {
    return res.json({
      summary: "## Company Profile\nSabre Dunder Mifflin Ltd (14876523) — UK-registered private limited company, incorporated March 2024. Paper products and office technology distribution. Registered at Slough Trading Estate.\n\n## Financial Overview\nRevenue: GBP 2.38M (FY2025). Operating profit: GBP 302K (12.7% margin). Net assets: GBP 525K. Cash: GBP 429K. Existing Barclays loan: GBP 200K outstanding.\n\n## Officers\nCEO: Dwight K. Schrute III (Afghan national, 60% owner) — EXPIRED PASSPORT, FORMER PEP (regional, Afghanistan, ended 2017), minor adverse media (bear safety fine).\nCFO: James D. Halpert (American, 40% owner) — clean across all checks.\n\n## Risk Indicators\n- CEO nationality: Afghanistan (EU AML high-risk third country)\n- CEO former PEP status\n- CEO expired identity document\n- Company age: 1 year (limited track record)\n- Accountant is a related party (CFO's practice)\n\n## Mitigating Factors\n- UK incorporation, active on Companies House\n- Clean sanctions screening for all entities\n- Revenue consistent with declared turnover\n- Simple ownership structure (2 natural persons)\n- No prior OP cases",
      modelVersion: "claude-sonnet-4-20250514",
      confidence: 0.91,
      timestamp: "2026-04-23T10:37:00Z",
    });
  }

  res.json({
    summary: `## Profile\n${req.body.customerId} — ${req.body.persona} customer since 2019. Helsinki-based.\n\n## Financial Overview\nCurrent account balance: €12,456. Average monthly income: €4,250.\n\n## Transaction Patterns\nUsual monthly outflow: €2,800–3,200. ${req.body.requestType === "money-transfer" ? "Current transfer request is significantly above typical pattern." : "No unusual patterns detected."}\n\n## Risk Indicators\n${req.body.riskLevel === "HIGH" ? "- Elevated risk score based on amount and jurisdiction\n- First-time beneficiary" : "No significant risk indicators."}\n\n## Previous Cases\nNo previous compliance cases on record.`,
    modelVersion: "claude-sonnet-4-20250514",
    confidence: 0.91,
    timestamp: ts(),
  });
});

app.post("/api/ai/detect-inconsistencies", async (req, res) => {
  await delay(500 + Math.random() * 700);
  if (sameText(req.body.customerId, "FI-BIZ-SDM-14876523")
    && sameText(req.body.persona, "business")
    && Number(req.body.declaredTurnover) === 2400000
    && Number(req.body.registeredTurnover) === 2384650) {
    return res.json({
      inconsistencies: [],
      inconsistenciesFound: false,
      inconsistencyCount: 0,
      modelVersion: "claude-sonnet-4-20250514",
      confidence: 0.94,
      timestamp: "2026-04-23T10:36:00Z",
    });
  }

  const hasInconsistency = chance(30);
  res.json({
    inconsistencies: hasInconsistency ? [
      {
        field: "annualTurnover",
        declaredValue: "€2,400,000",
        verifiedValue: "€1,800,000",
        source: "Finnish Trade Register (PRH)",
        severity: "HIGH",
        explanation: "Declared turnover exceeds registered turnover by 33%.",
      },
    ] : [],
    inconsistenciesFound: hasInconsistency,
    inconsistencyCount: hasInconsistency ? 1 : 0,
    modelVersion: "claude-sonnet-4-20250514",
    confidence: 0.88,
    timestamp: ts(),
  });
});

app.post("/api/ai/case-summary", async (req, res) => {
  await delay(600 + Math.random() * 800);
  res.json({
    caseSummary: `# Compliance Case Summary\n\n## 1. Case Overview\nReference: ${req.body.referenceNumber || "REQ-2026-XXXX"}\nCustomer: ${req.body.customerId}\nRequest: ${req.body.requestType}\nDate: ${ts()}\n\n## 2. Risk Assessment\nScore: ${req.body.riskScore || "N/A"}/100 (${req.body.riskLevel || "N/A"})\n\n## 3. Screening Results\nSanctions: ${req.body.screeningOutcome || "CLEAR"}\n\n## 4. Documents\nStatus: ${req.body.documentsStatus || "N/A"}\n\n## 5. Decision\nOutcome: ${req.body.kycOutcome || "PENDING"}\n\n*AI-generated summary — verify against source data*`,
    modelVersion: "claude-sonnet-4-20250514",
    timestamp: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 11. CORE BANKING SERVICE
//     Used by: execute-payment-transfer, apply-customer-changes,
//              update-customer-kyc-status, update-customer-risk-profile
// ═══════════════════════════════════════════════════════════════
app.post("/api/banking/transfer", async (req, res) => {
  await delay(200 + Math.random() * 300);
  res.json({
    transferId: `TRF-${rid()}`,
    status: "EXECUTED",
    executedAt: ts(),
    amount: req.body.amount,
    currency: req.body.currency || "EUR",
    sourceAccount: req.body.sourceAccount,
    destinationAccount: req.body.beneficiary,
    reference: req.body.reference,
  });
});

app.put("/api/banking/customers/:customerId", async (req, res) => {
  await delay(100 + Math.random() * 150);
  res.json({
    customerId: req.params.customerId,
    status: "UPDATED",
    updatedFields: Object.keys(req.body),
    updatedAt: ts(),
  });
});

app.put("/api/banking/customers/:customerId/kyc-status", async (req, res) => {
  await delay(80);
  res.json({ customerId: req.params.customerId, kycStatus: req.body.status || "CURRENT", updatedAt: ts() });
});

app.put("/api/banking/customers/:customerId/risk-profile", async (req, res) => {
  await delay(80);
  res.json({ customerId: req.params.customerId, riskRating: req.body.riskLevel || "MEDIUM", updatedAt: ts() });
});

// ═══════════════════════════════════════════════════════════════
// 12. NOTIFICATION SERVICE
//     Used by: send-customer-notification, send-document-request,
//              send-document-reminder, notify-sla-breach,
//              escalate-sla-breach
// ═══════════════════════════════════════════════════════════════
app.post("/api/notifications/send", async (req, res) => {
  await delay(50 + Math.random() * 100);
  if (sameText(req.body.type, "document-request")
    && sameText(req.body.customerId, "FI-BIZ-SDM-14876523")
    && sameText(req.body.subject, "Documents required for account opening — Sabre Dunder Mifflin Ltd (Ref: B2B-2026-00142)")) {
    return res.json({
      notificationId: "NOT-sdm-docreq-001",
      status: "SENT",
      channel: "email",
      recipient: "FI-BIZ-SDM-14876523",
      sentAt: "2026-04-23T10:30:05Z",
    });
  }

  if (sameText(req.body.type, "document-request")
    && sameText(req.body.customerId, "FI-BIZ-SDM-14876523")
    && sameText(req.body.subject, "Additional documents required — Sabre Dunder Mifflin Ltd (Ref: B2B-2026-00142)")) {
    return res.json({
      notificationId: "NOT-sdm-rfi-001",
      status: "SENT",
      channel: "email",
      recipient: "FI-BIZ-SDM-14876523",
      sentAt: "2026-04-23T11:00:00Z",
    });
  }

  console.log(`[Notification] ${req.body.type || "general"} → ${req.body.recipient || req.body.customerId}: ${req.body.subject || req.body.message || "(no subject)"}`);
  res.json({
    notificationId: `NOT-${rid()}`,
    status: "SENT",
    channel: req.body.channel || "email",
    recipient: req.body.recipient || req.body.customerId,
    sentAt: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 13. COMPLIANCE RECORD SERVICE
//     Used by: record-risk-assessment, record-screening-outcome,
//              record-compliance-decision, record-kyc-audit-trail,
//              record-investigation-findings, record-cancellation,
//              record-withdrawal, record-adhoc-trigger
// ═══════════════════════════════════════════════════════════════
app.post("/api/compliance/records", async (req, res) => {
  await delay(50 + Math.random() * 80);
  if (sameText(req.body.recordType, "screening-outcome")
    && sameText(req.body.customerId, "FI-BIZ-SDM-14876523")) {
    return res.json({
      recordId: "REC-sdm-scr-001",
      recordType: "screening-outcome",
      status: "RECORDED",
      storedAt: "2026-04-23T10:38:00Z",
    });
  }

  if (sameText(req.body.recordType, "investigation-findings")
    && sameText(req.body.customerId, "FI-BIZ-SDM-14876523")
    && req.body.investigationComplete === true
    && sameText(req.body.recommendation, "REQUEST_MORE_INFO")) {
    return res.json({
      recordId: "REC-sdm-inv-001",
      recordType: "investigation-findings",
      status: "RECORDED",
      storedAt: "2026-04-23T10:45:00Z",
    });
  }

  console.log(`[Compliance Record] ${req.body.recordType}: ${JSON.stringify(req.body).substring(0, 120)}...`);
  res.json({
    recordId: `REC-${rid()}`,
    recordType: req.body.recordType,
    status: "RECORDED",
    storedAt: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// 14. SAR / REGULATORY REPORTING SERVICE
//     Used by: prepare-sar-draft, file-sar-with-fiu
// ═══════════════════════════════════════════════════════════════
app.post("/api/regulatory/sar/draft", async (req, res) => {
  await delay(300 + Math.random() * 400);
  res.json({
    sarDraftId: `SAR-DRAFT-${rid()}`,
    status: "DRAFTED",
    narrative: `Suspicious activity detected for customer ${req.body.customerId}. ${req.body.triggerReason || "See attached case details."}`,
    createdAt: ts(),
  });
});

app.post("/api/regulatory/sar/file", async (req, res) => {
  await delay(500 + Math.random() * 500);
  console.log(`[SAR FILED] Customer: ${req.body.customerId}, Type: ${req.body.sarType || "SAR"}`);
  res.json({
    sarId: `SAR-${new Date().getFullYear()}-${rid()}`,
    status: "FILED",
    filedWith: "Finnish Financial Intelligence Unit (RAP)",
    filedAt: ts(),
    confirmationNumber: `FIU-${rid()}`,
  });
});

// ═══════════════════════════════════════════════════════════════
// 15. KYC REFRESH COHORT SERVICE
//     Used by: fetch-kyc-refresh-cohort, generate-batch-report
// ═══════════════════════════════════════════════════════════════
app.get("/api/compliance/refresh-cohort", async (req, res) => {
  await delay(200);
  const cohortSize = 5 + Math.floor(Math.random() * 10);
  res.json({
    refreshDate: ts(),
    cohort: Array.from({ length: cohortSize }, (_, i) => ({
      customerId: `FI-${chance(30) ? "BIZ-00" : "100"}${String(100000 + i).padStart(6, "0")}`,
      persona: chance(30) ? "business" : "retail",
      lastKycDate: new Date(Date.now() - 400 * 86400000).toISOString(),
      riskRating: pick(["LOW", "MEDIUM", "HIGH"]),
    })),
    totalDue: cohortSize,
  });
});

app.post("/api/compliance/batch-report", async (req, res) => {
  await delay(100);
  res.json({
    reportId: `RPT-${rid()}`,
    generatedAt: ts(),
    totalProcessed: req.body.totalProcessed || 0,
    approved: req.body.approved || 0,
    rejected: req.body.rejected || 0,
    escalated: req.body.escalated || 0,
  });
});

// ═══════════════════════════════════════════════════════════════
// VALIDATION ENDPOINTS (lightweight — return input with status)
// Used by: validate-transfer-details, validate-loan-application,
//          validate-detail-changes
// ═══════════════════════════════════════════════════════════════

app.post("/api/business-account/register", async (req, res) => {
  await delay(80 + Math.random() * 120);

  const {
    companyName,
    businessId,
    contactName,
    email,
    phone,
    financialProducts,
    assetManagementProducts,
  } = req.body || {};

  const financial = Array.isArray(financialProducts) ? financialProducts : [];
  const asset = Array.isArray(assetManagementProducts) ? assetManagementProducts : [];

  if (!companyName || !businessId || !contactName || !email || !phone) {
    return res.status(400).json({
      error: "VALIDATION_ERROR",
      message: "companyName, businessId, contactName, email, and phone are required",
    });
  }

  if (financial.length === 0 && asset.length === 0) {
    return res.status(400).json({
      error: "VALIDATION_ERROR",
      message: "Select at least one product from either product group",
    });
  }

  const registration = {
    registrationId: `BIZREG-${new Date().getFullYear()}-${rid().toUpperCase()}`,
    companyName,
    businessId,
    contactName,
    email,
    phone,
    financialProducts: financial,
    assetManagementProducts: asset,
    source: req.body?.source || "op-portal",
    status: "SUBMITTED",
    submittedAt: ts(),
  };

  BUSINESS_ACCOUNT_REGISTRATIONS.push(registration);
  console.log(`[Business Registration] ${registration.registrationId} - ${companyName}`);

  return res.status(201).json({
    registrationId: registration.registrationId,
    status: registration.status,
    submittedAt: registration.submittedAt,
  });
});

const BUSINESS_KYC_SUBMISSIONS = [];

app.post("/api/kyc/business", async (req, res) => {
  await delay(400 + Math.random() * 400);

  const companyName = req.body?.companyName || "";
  const companyRegNumber = req.body?.companyRegNumber || "";
  const industry = req.body?.industry || "";

  if (!companyName || !companyRegNumber || !industry) {
    return res.status(400).json({ error: "MISSING_FIELDS", message: "companyName, companyRegNumber and industry are required" });
  }

  const kycId = `KYC-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  const submission = {
    kycId,
    companyName,
    companyRegNumber,
    industry,
    submittedAt: ts(),
    status: "UNDER_REVIEW",
  };

  BUSINESS_KYC_SUBMISSIONS.push(submission);
  console.log(`[Business KYC] ${kycId} - ${companyName}`);

  return res.status(201).json({
    kycId: submission.kycId,
    status: submission.status,
    submittedAt: submission.submittedAt,
  });
});

app.post("/api/validation/:type", async (req, res) => {
  await delay(50);
  res.json({
    validationType: req.params.type,
    status: "VALID",
    validatedFields: Object.keys(req.body),
    timestamp: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// FALLBACK / UTILITY ENDPOINTS
// ═══════════════════════════════════════════════════════════════

// Rule-based crosscheck fallback (when AI is unavailable)
app.post("/api/compliance/rule-crosscheck", async (req, res) => {
  await delay(100);
  if (sameText(req.body.customerId, "FI-BIZ-SDM-14876523")
    && Number(req.body.declaredIncome) === 2400000
    && Number(req.body.creditBureauIncome) === 2384650) {
    return res.json({
      inconsistencies: [],
      inconsistenciesFound: false,
      method: "rule-based",
      timestamp: "2026-04-23T10:36:30Z",
    });
  }

  const discrepancy = chance(20);
  res.json({
    inconsistencies: discrepancy ? [{ field: "income", severity: "MEDIUM", detail: "Declared income exceeds credit bureau data by >20%" }] : [],
    inconsistenciesFound: discrepancy,
    method: "rule-based",
    timestamp: ts(),
  });
});

// Compliance reviewer assignment
app.post("/api/compliance/assign", async (req, res) => {
  await delay(50);
  const assignee = req.body.reviewLevel === "SENIOR" ? "Mikko Virtanen" : req.body.reviewLevel === "HEAD_OF_COMPLIANCE" ? "Päivi Laaksonen" : "Kaisa Nieminen";
  res.json({ assignee, reviewLevel: req.body.reviewLevel, assignedAt: ts() });
});

// Sanctions escalation trigger
app.post("/api/compliance/sanctions-escalation", async (req, res) => {
  await delay(80);
  console.log(`[SANCTIONS ESCALATION] Customer: ${req.body.customerId}`);
  res.json({ escalationId: `ESC-${rid()}`, status: "TRIGGERED", notified: ["Head of Compliance", "MLRO"], timestamp: ts() });
});

// ═══════════════════════════════════════════════════════════════
// B2B ONBOARDING SAMPLE PAYLOAD ENDPOINTS
// All paths intentionally contain "b2b".
// ═══════════════════════════════════════════════════════════════

app.get("/api/b2b/payloads", async (_req, res) => {
  await delay(40 + Math.random() * 60);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;
  res.json(clone(payloads));
});

app.get("/api/b2b/process-start", async (_req, res) => {
  await delay(40 + Math.random() * 60);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;
  res.json(clone(payloads.processStart));
});

app.get("/api/b2b/service-tasks", async (_req, res) => {
  await delay(40 + Math.random() * 60);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;
  const tasks = payloads.serviceTasks || {};
  res.json({
    count: Object.keys(tasks).length,
    items: Object.entries(tasks).map(([taskKey, data]) => ({
      taskKey,
      description: data._description || "",
      bpmnElement: data._bpmnElement || "",
    })),
  });
});

app.get("/api/b2b/service-tasks/:taskKey", async (req, res) => {
  await delay(50 + Math.random() * 70);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;

  const task = payloads.serviceTasks?.[req.params.taskKey];
  if (!task) {
    return res.status(404).json({
      error: "NOT_FOUND",
      message: `Unknown b2b service task key: ${req.params.taskKey}`,
    });
  }

  return res.json(clone(task));
});

app.post("/api/b2b/service-tasks/:taskKey/mock", async (req, res) => {
  await delay(80 + Math.random() * 120);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;

  const task = payloads.serviceTasks?.[req.params.taskKey];
  if (!task) {
    return res.status(404).json({
      error: "NOT_FOUND",
      message: `Unknown b2b service task key: ${req.params.taskKey}`,
    });
  }

  return res.json({
    taskKey: req.params.taskKey,
    mockedAt: ts(),
    input: Object.keys(req.body || {}).length > 0 ? req.body : clone(task.input),
    output: clone(task.output),
  });
});

app.get("/api/b2b/messages", async (_req, res) => {
  await delay(40 + Math.random() * 60);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;
  res.json(clone(payloads.messageCorrelation || {}));
});

app.get("/api/b2b/messages/:messageKey", async (req, res) => {
  await delay(40 + Math.random() * 60);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;

  const msg = payloads.messageCorrelation?.[req.params.messageKey];
  if (!msg) {
    return res.status(404).json({
      error: "NOT_FOUND",
      message: `Unknown b2b message key: ${req.params.messageKey}`,
    });
  }

  return res.json(clone(msg));
});

app.get("/api/b2b/dmn", async (_req, res) => {
  await delay(40 + Math.random() * 60);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;
  res.json(clone(payloads.dmnInputs || {}));
});

app.get("/api/b2b/dmn/:decisionKey", async (req, res) => {
  await delay(40 + Math.random() * 60);
  const payloads = requireB2bPayloads(res);
  if (!payloads) return;

  const decision = payloads.dmnInputs?.[req.params.decisionKey];
  if (!decision) {
    return res.status(404).json({
      error: "NOT_FOUND",
      message: `Unknown b2b DMN key: ${req.params.decisionKey}`,
    });
  }

  return res.json(clone(decision));
});

// ═══════════════════════════════════════════════════════════════
// HEALTH CHECK
// ═══════════════════════════════════════════════════════════════
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "op-mock-services",
    endpoints: 15,
    fastMode: FAST,
    timestamp: ts(),
  });
});

// ═══════════════════════════════════════════════════════════════
// ENDPOINT INDEX (lists all routes)
// ═══════════════════════════════════════════════════════════════
app.get("/", (req, res) => {
  const routes = [];
  app._router.stack.forEach((r) => {
    if (r.route) {
      routes.push({
        method: Object.keys(r.route.methods).join(",").toUpperCase(),
        path: r.route.path,
      });
    }
  });
  res.json({
    service: "OP Financial Group — Mock External Services",
    description: "Simulates all external APIs used by the BPMN processes",
    endpoints: routes,
    usage: "Configure your job workers to call these endpoints instead of real external services",
  });
});

// ═══════════════════════════════════════════════════════════════
// 16. UBO OWNERSHIP CHAIN ANALYSIS SERVICE
//     Used by: analyse-ubo-ownership-chain
//     POST /api/ubo/analyse
// ═══════════════════════════════════════════════════════════════

app.post("/api/ubo/analyse", async (req, res) => {
  await delay(200 + Math.random() * 300);

  const { companyId, companyName, jurisdiction = "FI" } = req.body || {};

  if (!companyId && !companyName) {
    return res.status(400).json({
      error: "VALIDATION_ERROR",
      message: "companyId or companyName is required",
    });
  }

  const analysisId = `UBO-${rid()}`;

  // ── Static override: Sabre Dunder Mifflin Ltd ──
  if (sameText(companyName, "Sabre Dunder Mifflin") || sameText(companyName, "Sabre Dunder Mifflin Ltd") || companyId === "14876523") {
    return res.json({
      analysisId,
      analysedAt: ts(),
      companyId: companyId || "14876523",
      companyName: "Sabre Dunder Mifflin Ltd",
      jurisdiction: jurisdiction || "GB",
      chainDepth: 1,
      naturalPersons: [
        {
          name: "Dwight Kurt Schrute III",
          nationality: "AF",
          ownershipPct: 60,
          controlType: "DIRECT",
          pepStatus: "FORMER_PEP",
          pepDetail: "Regional government official, Afghanistan, ended 2017",
          sanctionsStatus: "CLEAR",
          depth: 1,
        },
        {
          name: "James Duncan Halpert",
          nationality: "US",
          ownershipPct: 40,
          controlType: "DIRECT",
          pepStatus: "CLEAR",
          sanctionsStatus: "CLEAR",
          depth: 1,
        },
      ],
      intermediaryEntities: [],
      circularOwnershipDetected: false,
      riskFlags: ["FORMER_PEP_IN_OWNERSHIP_CHAIN", "HIGH_RISK_NATIONALITY_OWNER"],
      overallRisk: "HIGH",
      summary: "Two natural-person beneficial owners identified. CEO Dwight K. Schrute III (60%, Afghan national) carries former PEP status (regional, Afghanistan, ended 2017). CFO James D. Halpert (40%, US national) is clear across all checks. Enhanced due diligence required for PEP owner.",
    });
  }

  // Deterministically flag some companies as complex / high-risk
  const isComplex = chance(25);
  const hasCircular = chance(8);
  const hasForeignShell = chance(15);

  const naturalPersons = [
    {
      name: pick(FINNISH_NAMES),
      nationality: pick(["FI", "FI", "FI", "SE", "DE", "LU", "MT"]),
      ownershipPct: isComplex ? 51 : 100,
      controlType: "DIRECT",
      pepStatus: chance(5) ? "PEP" : "CLEAR",
      sanctionsStatus: "CLEAR",
      depth: 1,
    },
  ];

  if (isComplex) {
    naturalPersons.push({
      name: pick(FINNISH_NAMES),
      nationality: pick(["FI", "FI", "SE", "EE", "LV"]),
      ownershipPct: 49,
      controlType: "DIRECT",
      pepStatus: "CLEAR",
      sanctionsStatus: "CLEAR",
      depth: 1,
    });
  }

  const intermediaryEntities = isComplex
    ? [
        {
          name: `${pick(["Nordic", "Baltic", "Euro", "Helsinki"])} Holdings ${pick(["Ltd", "S.A.", "GmbH", "B.V."])}`,
          jurisdiction: pick(["LU", "NL", "MT", "CY", "IE"]),
          ownershipPct: hasForeignShell ? 100 : 51,
          entityType: "HOLDING_COMPANY",
          depth: 2,
        },
      ]
    : [];

  const riskFlags = [];
  if (hasForeignShell) riskFlags.push("FOREIGN_SHELL_COMPANY");
  if (hasCircular) riskFlags.push("CIRCULAR_OWNERSHIP_SUSPECTED");
  if (naturalPersons.some(p => p.pepStatus === "PEP")) riskFlags.push("PEP_IN_OWNERSHIP_CHAIN");
  if (intermediaryEntities.some(e => ["LU", "MT", "CY"].includes(e.jurisdiction))) riskFlags.push("HIGH_RISK_JURISDICTION_ENTITY");

  const overallRisk = riskFlags.length >= 2 ? "HIGH" : riskFlags.length === 1 ? "MEDIUM" : "LOW";

  res.json({
    analysisId,
    analysedAt: ts(),
    companyId: companyId || null,
    companyName: companyName || null,
    jurisdiction,
    chainDepth: isComplex ? 2 : 1,
    naturalPersons,
    intermediaryEntities,
    circularOwnershipDetected: hasCircular,
    riskFlags,
    overallRisk,
    summary: riskFlags.length === 0
      ? "Simple ownership structure. All beneficial owners identified and verified."
      : `Complex ownership structure detected. ${riskFlags.length} risk flag(s): ${riskFlags.join(", ")}.`,
  });
});

// ═══════════════════════════════════════════════════════════════
// 17. SOURCE OF WEALTH VERIFICATION SERVICE
//     Used by: verify-source-of-wealth
//     POST /api/wealth/verify
// ═══════════════════════════════════════════════════════════════

app.post("/api/wealth/verify", async (req, res) => {
  await delay(150 + Math.random() * 250);

  const { customerId, declaredSource, declaredAmount, currency = "EUR" } = req.body || {};

  if (!customerId) {
    return res.status(400).json({
      error: "VALIDATION_ERROR",
      message: "customerId is required",
    });
  }

  const verificationId = `SOW-${rid()}`;

  // ── Static override: Sabre Dunder Mifflin Ltd ──
  const isSabre = sameText(customerId, "US-BIZ-SABRE-001") || sameText(customerId, "14876523") || sameText(customerId, "FI-BIZ-SABRE-001");
  if (isSabre) {
    return res.json({
      verificationId,
      verifiedAt: ts(),
      customerId,
      verificationStatus: "PARTIALLY_VERIFIED",
      declaredSource: declaredSource || "Business income",
      verifiedSource: "Business income",
      declaredAmount: declaredAmount || 2384650,
      currency,
      amountConsistent: true,
      documentationGaps: ["ACCOUNTANT_IS_RELATED_PARTY"],
      verifiedEmployer: null,
      riskIndicators: ["SOURCE_OF_WEALTH_REQUIRES_ENHANCED_REVIEW", "OWNER_FORMER_PEP"],
      recommendation: "Business income verified against Companies House filing (GBP 2.38M turnover, FY2025). Amount consistent with declared figure. However, company accountant (CFO James D. Halpert's practice) is a related party — independent third-party verification of financials recommended. CEO Dwight K. Schrute III carries former PEP status; apply enhanced source of wealth scrutiny per AML policy section 4.3.",
    });
  }

  const sources = [
    { origin: "Employment salary", employer: pick(["Reaktor Oy", "Nokia Oyj", "Wärtsilä", "OP Financial Group", "Tieto Oyj"]), verifiable: true },
    { origin: "Business income", employer: null, verifiable: chance(80) },
    { origin: "Inheritance", employer: null, verifiable: chance(60) },
    { origin: "Property sale", employer: null, verifiable: chance(75) },
    { origin: "Investment returns", employer: null, verifiable: chance(70) },
  ];

  const resolvedSource = sources.find(s =>
    declaredSource && s.origin.toLowerCase().includes(declaredSource.toLowerCase())
  ) || pick(sources);

  const amountConsistent = declaredAmount
    ? chance(75) // 75% chance declared amount is consistent with verified records
    : true;

  const documentationGaps = [];
  if (!resolvedSource.verifiable) documentationGaps.push("INCOME_SOURCE_UNVERIFIABLE");
  if (!amountConsistent) documentationGaps.push("AMOUNT_INCONSISTENT_WITH_RECORDS");
  if (chance(10)) documentationGaps.push("MISSING_TAX_RECORDS");

  const verificationStatus = documentationGaps.length === 0
    ? "VERIFIED"
    : documentationGaps.length === 1
      ? "PARTIALLY_VERIFIED"
      : "UNVERIFIED";

  res.json({
    verificationId,
    verifiedAt: ts(),
    customerId,
    verificationStatus,
    declaredSource: declaredSource || resolvedSource.origin,
    verifiedSource: resolvedSource.origin,
    declaredAmount: declaredAmount || null,
    currency,
    amountConsistent,
    documentationGaps,
    ...(resolvedSource.employer ? { verifiedEmployer: resolvedSource.employer } : {}),
    riskIndicators: documentationGaps.length > 0 ? ["SOURCE_OF_WEALTH_UNCONFIRMED"] : [],
    recommendation: verificationStatus === "VERIFIED"
      ? "Source of wealth confirmed. No further action required."
      : verificationStatus === "PARTIALLY_VERIFIED"
        ? "Partial verification. Request supporting documentation from customer."
        : "Source of wealth could not be verified. Escalate for enhanced due diligence.",
  });
});

// ═══════════════════════════════════════════════════════════════
// START
// ═══════════════════════════════════════════════════════════════
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║  OP Mock Services API                                        ║
║  Port: ${PORT}                                                 ║
║  Mode: ${FAST ? "FAST (no delays)" : "REALISTIC (50-800ms delays)"}                        ║
║                                                              ║
║  15 endpoint groups covering 44 service task types           ║
║  GET / for full endpoint index                               ║
╚══════════════════════════════════════════════════════════════╝
  `);
});
