# Agentic AI in the OP Compliance Process Architecture
## Implementation Specification

---

## Executive Summary

The process architecture contains **4 recommended AI touchpoints**, **2 optional AI enhancements**, and **4 areas where AI must not be the decision-maker**. Every AI step is already modeled in the BPMN with error boundary events and deterministic fallbacks, so the processes run with or without AI — AI improves speed and quality but is never a single point of failure.

---

## 1. Where AI Is Already Built Into the BPMN

These are the service tasks in the BPMN that have `ai-` prefixed task types. Each has an error boundary event routing to a fallback task if the AI service is unavailable or returns low-confidence results.

```
kyc-evaluation.bpmn (central orchestration)
│
├── task_ai_customer_summary        ──▶ "ai-customer-context-summary"
│   └── boundary_ai_summary_error   ──▶ task_ai_summary_fallback (set empty summary)
│
├── task_ai_inconsistency           ──▶ "ai-inconsistency-detection"
│   └── boundary_ai_inconsistency_error ──▶ task_rule_based_crosscheck (DMN fallback)
│
└── task_ai_case_summary            ──▶ "ai-generate-case-summary"
    └── boundary_ai_case_summary_error ──▶ task_case_summary_fallback (template summary)


document-collection.bpmn (document handling)
│
└── task_ai_extract                 ──▶ "ai-document-extraction"
    └── boundary_ai_extract_error   ──▶ task_manual_doc_review (human user task)
    └── gw_confidence (< 0.85?)     ──▶ task_manual_low_confidence (human user task)


adhoc-compliance-review.bpmn (ad-hoc reviews)
│
└── task_ai_summary                 ──▶ "ai-generate-case-summary" (same worker)
```

---

## 2. Recommended AI Steps (Build These)

### AI-01: Document Extraction & Validation

**BPMN task**: `task_ai_extract` in `document-collection.bpmn`
**Job worker type**: `ai-document-extraction`

**What it does**: When a customer uploads identity documents, proof of address, financial statements, or other required documents, this AI step extracts structured data from the unstructured document and validates it against expected values.

**Why AI is the right choice**: Documents come in hundreds of formats — handwritten utility bills, scanned passports, multi-page financial statements as PDFs, photos of bank statements. Rule-based OCR alone cannot handle the variety. A multimodal LLM or specialized document AI model can interpret layout, extract fields regardless of format, and flag anomalies that rule-based systems miss (e.g., a utility bill with a date in the future, or a financial statement where the numbers don't add up).

**Implementation**:

```
Inputs (from process variables):
  - uploadedDocuments[]        → file references (URLs or base64)
  - requiredDocuments[]        → expected document types from DMN
  - customerId                 → for cross-referencing
  - persona                    → retail vs business (affects expected documents)

Processing:
  1. For each uploaded document:
     a. Send to document AI service (e.g., Claude with vision, AWS Textract, Google Document AI)
     b. Extract structured fields:
        - For proof_of_identity: full name, date of birth, document number, expiry date, issuing country
        - For proof_of_address: name, address lines, date, issuing authority
        - For financial_statements: company name, revenue, expenses, net income, fiscal year
        - For source_of_funds: origin description, amounts, dates
     c. Compute confidence score per field (0.0 – 1.0)
     d. Validate extracted fields against customer profile:
        - Does the name match the customer record?
        - Is the address consistent with declared address?
        - Is the document expired?
        - Are financial figures consistent with declared values?

Outputs (set as process variables):
  - documentExtractions: {
      documents: [{
        documentType: "proof_of_identity",
        extractedFields: { fullName: "Elina Virtanen", dateOfBirth: "1988-03-15", ... },
        fieldConfidences: { fullName: 0.97, dateOfBirth: 0.94, ... },
        overallConfidence: 0.95,
        validationFlags: [],           // e.g. ["name_mismatch", "expired"]
        isValid: true
      }, ...],
      overallStatus: "COMPLETE" | "PARTIAL" | "INVALID"
    }
  - aiConfidence: 0.95                 // lowest per-document confidence
  - documentsStatus: "COMPLETE"        // feeds into DMN decision
```

**Routing after extraction**:
- Overall confidence ≥ 0.85 AND no validation flags → auto-accept, set `documentsStatus = "COMPLETE"`
- Overall confidence < 0.85 OR validation flags present → route to `task_manual_low_confidence` user task (analyst reviews AI output + original document)
- AI service error → error boundary catches, routes to `task_manual_doc_review` user task (analyst reviews from scratch)

**Guardrails**:
- Never auto-accept documents for HIGH risk cases regardless of confidence — always route to manual confirmation
- Log the full AI response including confidence scores, not just the extracted fields
- If the AI detects potential document tampering (inconsistent fonts, pixel artifacts, metadata anomalies), always flag for manual review regardless of confidence
- Rate-limit document submissions per customer to prevent abuse

**Camunda integration pattern**:
```typescript
// Job worker implementation sketch
const worker = zeebeClient.createWorker({
  taskType: "ai-document-extraction",
  taskHandler: async (job) => {
    try {
      const { uploadedDocuments, requiredDocuments, customerId, persona } = job.variables;
      
      const results = await Promise.all(
        uploadedDocuments.map(doc => documentAIService.extract(doc))
      );
      
      const overallConfidence = Math.min(...results.map(r => r.overallConfidence));
      const hasFlags = results.some(r => r.validationFlags.length > 0);
      
      return job.complete({
        documentExtractions: { documents: results, overallStatus: hasFlags ? "PARTIAL" : "COMPLETE" },
        aiConfidence: overallConfidence,
        documentsStatus: overallConfidence >= 0.85 && !hasFlags ? "COMPLETE" : "NEEDS_REVIEW",
      });
    } catch (error) {
      // Throw BPMN error to trigger the error boundary → manual review
      return job.error("AI_EXTRACTION_FAILED", "Document AI service unavailable");
    }
  },
});
```

---

### AI-02: Customer Context Summarization

**BPMN task**: `task_ai_customer_summary` in `kyc-evaluation.bpmn`
**Job worker type**: `ai-customer-context-summary`

**What it does**: Before a compliance analyst reviews a case, this AI step synthesizes information from multiple data sources into a concise briefing document — saving the analyst 15–30 minutes of manual data gathering per case.

**Why AI is the right choice**: Analysts currently spend significant time navigating between CRM screens, transaction history, previous case files, screening results, and external data sources to build context. An LLM can ingest all of these in parallel, identify the most relevant facts, spot patterns across data sources, and present a structured briefing that highlights what matters.

**Implementation**:

```
Inputs (gathered by preceding service tasks in kyc-evaluation.bpmn):
  - customerId
  - persona (retail/business)
  - requestType
  - formData (the current request details)
  - riskScore, riskLevel, riskFactors (from risk-assessment)
  - Customer profile data (from fetch-customer-profile worker)
  - Transaction history summary (from fetch-transaction-history worker)
  - Any previous compliance cases for this customer (queried from Camunda)

Processing:
  1. Aggregate all input data into a structured prompt
  2. Send to LLM with a system prompt specifying:
     - Output format (structured sections)
     - Factual-only constraint (no speculation)
     - Source attribution requirement
     - Compliance-appropriate language
  3. Parse and validate LLM response

LLM prompt structure:
  "You are a compliance analyst assistant at a Finnish bank.
   Summarize the following customer data for a compliance case review.
   
   Rules:
   - State only facts supported by the provided data
   - Reference specific data sources for each claim
   - Highlight risk indicators and anomalies
   - Do not speculate or make recommendations
   - Use structured sections: Profile, Financial Overview, 
     Transaction Patterns, Risk Indicators, Previous Cases
   
   Customer data:
   [... structured JSON of all inputs ...]"

Outputs:
  - customerSummary: "## Profile\nElina Virtanen (FI-100234567), retail customer 
    since 2019. Helsinki-based. No previous compliance flags.\n\n
    ## Financial Overview\nCurrent account balance: €12,456. 
    Average monthly income: €4,250 (salary from Reaktor Oy).\n\n
    ## Transaction Patterns\nUsual monthly outflow: €2,800–3,200. 
    Current request (€49,500) is 15x the typical single transaction.\n\n
    ## Risk Indicators\n- Transaction amount significantly exceeds 
    historical pattern\n- Destination: Malta (EU high-risk third country list)\n
    - No prior relationship with beneficiary\n\n
    ## Previous Cases\nNo previous compliance cases on record."
```

**Guardrails**:
- Output must be purely factual — if the LLM produces speculative statements ("this could indicate money laundering"), strip them and log the violation
- Maximum output length: 2000 tokens (prevents verbose, unhelpful summaries)
- The summary is displayed as read-only context in the compliance review form — it cannot influence the DMN decision logic
- Include a disclaimer line: "AI-generated summary — verify against source data"

**Fallback**: If the LLM service is unavailable, the error boundary routes to `task_ai_summary_fallback`, which sets `customerSummary = null`. The analyst proceeds without a summary — this is standard operating procedure, just slower.

---

### AI-03: Inconsistency Detection

**BPMN task**: `task_ai_inconsistency` in `kyc-evaluation.bpmn`
**Job worker type**: `ai-inconsistency-detection`

**What it does**: Cross-references information the customer declared (on the portal form and in their profile) against external data sources and internal records to find discrepancies that may indicate fraud, misrepresentation, or elevated risk.

**Why AI is the right choice**: Inconsistency detection across unstructured and semi-structured data from multiple sources is exactly where pattern-matching AI excels. A rule-based system can check "declared income = registry income" but cannot catch nuanced discrepancies like "customer claims to be employed at Company X, but Company X's trade register shows it was dissolved 6 months ago" or "financial statements show revenue of €2.4M but the bank account only received €1.1M in deposits over the same period."

**Implementation**:

```
Inputs:
  - Customer-declared data (from formData):
    - Retail: name, address, income, employment status
    - Business: company name, turnover, entity type, VAT ID, beneficial ownership
  - External registry data (fetched by preceding service tasks):
    - Population register (address, identity)
    - Trade register / PRH (company details, directors, status)
    - Tax authority (declared income bands, if available)
    - Credit bureau data
  - Internal bank data:
    - Transaction volumes vs declared income/turnover
    - Account age and activity patterns
    - Previous applications and their declared data

Processing:
  1. Structure all data sources into comparable categories
  2. Send to LLM with comparison-specific prompt:
     "Compare the customer-declared data against the verified external data.
      For each field, state whether it is consistent, inconsistent, or unverifiable.
      For inconsistencies, provide:
      - The declared value
      - The external/internal value
      - The source of the external value
      - A severity rating: HIGH / MEDIUM / LOW
      - A brief explanation of why this is concerning
      
      Only flag genuine inconsistencies with evidence.
      Do not flag minor formatting differences or rounding."
  3. Parse structured response
  4. Validate that each flagged inconsistency references specific data

Outputs:
  - inconsistencies: [
      {
        field: "annualTurnover",
        declaredValue: "€2,400,000",
        verifiedValue: "€1,800,000",
        source: "Finnish Trade Register (PRH)",
        severity: "HIGH",
        explanation: "Declared turnover exceeds registered turnover by 33%. 
                      This discrepancy exceeds the 10% tolerance threshold."
      },
      {
        field: "companyAge",
        declaredValue: null,
        verifiedValue: "Registered 2024-08-15 (< 2 years)",
        source: "Finnish Trade Register (PRH)",
        severity: "MEDIUM",
        explanation: "Company incorporated less than 2 years ago. 
                      Combined with the turnover discrepancy, this increases risk."
      }
    ]
  - inconsistenciesFound: true    // boolean flag for DMN
  - inconsistencyCount: 2         // for DMN review-routing threshold
```

**How this feeds the process**:
- `inconsistenciesFound` is an input to `dmn-review-routing` — if true, the case is routed to manual review even if the risk score alone wouldn't require it
- `inconsistencies` array is displayed in the compliance review form (read-only) so the analyst can see what the AI flagged and investigate further
- The AI flags are advisory — they don't change the risk score or trigger automatic rejection

**Fallback**: Error boundary routes to `task_rule_based_crosscheck`, which runs a simpler deterministic comparison (e.g., "is declared income within 20% of credit bureau income?"). Less comprehensive but always available.

---

### AI-04: Case Summary Generation

**BPMN task**: `task_ai_case_summary` in `kyc-evaluation.bpmn` and `task_ai_summary` in `adhoc-compliance-review.bpmn`
**Job worker type**: `ai-generate-case-summary`

**What it does**: After all checks are complete and a decision has been made, this step auto-generates a structured case summary suitable for regulatory reporting, internal audit, and record-keeping.

**Why AI is the right choice**: Compliance teams spend hours writing case summaries that follow a regulatory template but must incorporate case-specific facts from the audit trail. An LLM can draft this in seconds, consistently following the template, and including all relevant facts from the process variables — the analyst then reviews and approves rather than writing from scratch.

**Implementation**:

```
Inputs (all process variables at this point):
  - Full audit trail array
  - Risk assessment results (score, level, factors)
  - Screening results (sanctions, PEP, adverse media)
  - Document verification results
  - Inconsistency findings
  - Compliance decision and rationale
  - Customer profile data
  - Original request details

Processing:
  1. Send all inputs to LLM with regulatory template prompt:
     "Generate a compliance case summary following this structure:
      
      1. CASE OVERVIEW: Reference number, customer, request type, dates
      2. RISK ASSESSMENT: Score, level, contributing factors
      3. SCREENING RESULTS: Sanctions, PEP, adverse media outcomes
      4. DOCUMENT VERIFICATION: Documents collected, verification status
      5. FINDINGS: Key findings including any inconsistencies
      6. DECISION: Final outcome, rationale, deciding analyst
      7. ACTIONS: Any follow-up actions required
      
      Rules:
      - Include ALL adverse findings — never omit negative information
      - Use precise dates and reference numbers
      - Quote the analyst's rationale verbatim
      - Flag if any mandatory check was skipped or failed"

Outputs:
  - caseSummary: structured markdown document (1500–3000 words)
```

**Guardrails**:
- Post-generation validation: check that all mandatory sections are present, that adverse findings from the audit trail appear in the summary, and that the decision section matches the actual `kycOutcome`
- If the validation finds omissions (e.g., a sanctions hit is in the audit trail but not in the summary), reject the generation and retry once, then fall back to template
- The analyst reviews the summary before it's finalized — it's never auto-published

**Fallback**: Template-based summary using string interpolation from process variables. Less narrative quality but structurally complete.

---

## 3. Optional AI Enhancements (Build Later)

### AI-05: Draft Customer Communications

**Not in BPMN yet** — would be added as a service task before `send-customer-notification` tasks.

**What it would do**: Draft context-appropriate customer communications:
- Document request letters ("We need the following documents to process your loan application...")
- Clarification requests ("We noticed a discrepancy in your declared turnover...")
- Rejection letters ("Unfortunately, we are unable to proceed with your transfer at this time...")

**Why optional**: Standard template-based notifications work adequately for most cases. AI adds value for edge cases where the communication needs to reference specific findings, but the analyst must review every customer-facing communication before sending, so the time saving is modest.

**If implemented**:
- Add a `ai-draft-communication` service task before each `send-customer-notification` task
- LLM drafts the message → stored as variable `draftCommunication`
- Add a user task for analyst to review/edit the draft → then the existing notification task sends it
- Language support: Finnish, Swedish, English (based on customer's `language` preference)

### AI-06: Next-Best-Action Recommendations

**Not in BPMN yet** — would be added to the compliance review form as contextual suggestions.

**What it would do**: Based on the case profile, risk indicators, and outcomes of similar historical cases, suggest what investigation steps the analyst should take next.

**Why optional**: Experienced analysts already know what to do. This helps junior analysts and improves consistency, but the analyst retains full discretion.

**If implemented**:
- Add a `ai-recommend-actions` service task before `call_compliance_review` in `kyc-evaluation.bpmn`
- Feed it: current case variables + anonymized summaries of similar resolved cases
- Output: `recommendedActions[]` array displayed in the review form
- The existing `recommendedActions` field in the mock data already anticipates this

---

## 4. Where AI Must NOT Make Decisions

These are **deterministic BPMN/DMN steps** that must remain auditable, repeatable, and explainable:

| Process Step | Why Not AI | What Handles It |
|---|---|---|
| KYC applicability (does this request need KYC?) | Regulatory requirement: rules must be deterministic and auditable. A regulator must be able to reproduce why a specific request did or didn't trigger KYC. | `dmn-kyc-applicability` (FIRST hit policy) |
| Risk score calculation | Must be reproducible: same inputs must always produce same score. AI scores would vary between runs, making audit impossible. | `dmn-risk-score` (COLLECT/SUM) |
| Risk level classification | Threshold-based classification must be deterministic. | `dmn-risk-level` (FIRST) |
| Required checks determination | Which compliance checks run must be determined by policy, not probability. | `dmn-required-checks` (FIRST) |
| Sanctions/PEP screening pass/fail | Legal requirement: screening must use approved lists with deterministic matching. AI can supplement (see note below) but cannot replace. | `sanctions-screening.bpmn` service tasks calling approved screening providers |
| Review routing (who reviews, at what level) | SLA and escalation paths must be deterministic for operational accountability. | `dmn-review-routing` (FIRST) |
| Final KYC decision | Regulated outcome. Must follow deterministic logic based on gathered evidence. For medium/high risk, must have human approval. | `dmn-kyc-decision` (FIRST) + human review |
| Loan auto-approve/reject thresholds | Credit decisions must be explainable under consumer protection law. | `dmn-loan-decision-routing` (FIRST) |
| SAR filing decision | Legal obligation: decision to file a Suspicious Activity Report must be made by a qualified human. | `task_approve_sar` user task |

**Note on sanctions screening + AI**: While the screening pass/fail itself must use deterministic list matching, AI can add value in the **hit review** step. When a screening provider returns a partial name match, the analyst currently manually compares the matched entity against the customer. An AI step could pre-score the likelihood of a true match vs. false positive, but the final determination (`HIT_CONFIRMED` vs `HIT_FALSE_POSITIVE`) must remain a human decision on the `task_review_hits` user task.

---

## 5. Implementation Priority

| Priority | AI Step | Impact | Effort | Dependencies |
|---|---|---|---|---|
| **P1** | AI-01: Document extraction | High — eliminates manual data entry for ~70% of documents | Medium | Document AI service (Claude Vision, Textract, or Google DocAI) |
| **P1** | AI-04: Case summary generation | High — saves 20–30 min per case for compliance analysts | Low | LLM API (any capable model) |
| **P2** | AI-02: Customer context summary | Medium — reduces analyst context-gathering time | Low | LLM API + data aggregation layer |
| **P2** | AI-03: Inconsistency detection | Medium — catches discrepancies humans miss | Medium | LLM API + external registry integrations |
| **P3** | AI-05: Draft communications | Low — templates work adequately for most cases | Low | LLM API |
| **P3** | AI-06: Next-best-action | Low — mainly helps junior analysts | Medium | LLM API + historical case data |

---

## 6. Observability and Audit Requirements

Every AI step must log:

```json
{
  "aiStepId": "AI-01",
  "processInstanceKey": "4503599632829662",
  "taskType": "ai-document-extraction",
  "timestamp": "2026-04-15T08:14:22Z",
  "modelId": "claude-sonnet-4-20250514",
  "modelVersion": "claude-sonnet-4-20250514",
  "inputTokens": 4200,
  "outputTokens": 850,
  "latencyMs": 2340,
  "overallConfidence": 0.92,
  "outputSummary": "Extracted 8 fields from proof_of_identity. All fields above 0.85 confidence. No validation flags.",
  "humanOverrideRequired": false,
  "humanOverrideApplied": false,
  "fallbackTriggered": false
}
```

This log should be:
- Appended to the `auditTrail` process variable (visible in compliance dashboard)
- Written to a separate AI audit log (for model monitoring and drift detection)
- Queryable by model version (so you can assess impact when updating models)

---

## 7. Process Flow: With AI vs Without AI

The BPMN is designed so that removing AI doesn't break anything — it just makes processes slower and more manual-labor-intensive.

```
WITH AI (happy path):
  Customer uploads passport
    → AI extracts name, DOB, expiry (2.3 seconds, confidence 0.97)
    → Auto-accepted
    → Analyst sees pre-filled, verified data in review form
    → Total time for document step: ~3 seconds

WITHOUT AI (fallback):
  Customer uploads passport
    → AI service timeout → error boundary fires
    → Routes to manual document review user task
    → Analyst opens document, manually reads and types each field
    → Total time for document step: ~8 minutes

WITH AI (context summary):
  KYC evaluation reaches compliance review
    → AI generates 500-word customer briefing (1.8 seconds)
    → Analyst reads briefing, immediately understands the case
    → Review time: ~5 minutes

WITHOUT AI:
  KYC evaluation reaches compliance review
    → customerSummary = null (fallback)
    → Analyst navigates CRM, transaction system, previous cases manually
    → Review time: ~25 minutes
```

This is the core value proposition: AI doesn't change what decisions are made, it changes how fast and how well-informed those decisions are.
