# Integration Guide: UIs ↔ BPMN/DMN Processes

This document maps every action in the two portal UIs to the BPMN and DMN artefacts, explains the data flow end-to-end, and identifies the wiring needed in the BFF server.

---

## Architecture Overview

```
┌────────────────────────┐   ┌─────────────────────────┐
│   Customer Portal      │   │  Compliance Dashboard   │
│   (CustomerPortal.jsx) │   │  (ComplianceDashboard   │
│                        │   │   .jsx)                  │
│  • Transfer money      │   │  • View flagged cases    │
│  • Apply for loan      │   │  • Review case detail    │
│  • Update details      │   │  • Resolve / escalate    │
│  • View request status │   │  • Dashboard KPIs        │
└──────────┬─────────────┘   └──────────┬──────────────┘
           │                            │
           └──────────┬─────────────────┘
                      ▼
            ┌───────────────────┐
            │   BFF Server      │
            │   (server.ts +    │
            │    compliance-    │
            │    routes.ts)     │
            └─────────┬─────────┘
                      │
                      ▼
            ┌───────────────────────────────────────────┐
            │   Camunda 8 SaaS                          │
            │                                           │
            │   BPMN Processes         DMN Decisions     │
            │   ├─ payment-transfer    ├─ kyc-applicab. │
            │   ├─ loan-application    ├─ risk-score    │
            │   ├─ customer-details    ├─ risk-level    │
            │   ├─ kyc-evaluation      ├─ required-chks │
            │   ├─ risk-assessment     ├─ doc-requirem. │
            │   ├─ sanctions-screen.   ├─ review-route  │
            │   ├─ document-collect.   ├─ kyc-decision  │
            │   ├─ compliance-review   ├─ change-sensit.│
            │   ├─ periodic-refresh    └─ loan-dec-rout.│
            │   └─ adhoc-review                         │
            └───────────────────────────────────────────┘
```

---

## Part 1: Customer Portal → BPMN Processes

### 1.1 Transfer Money

**UI action**: Customer fills transfer form → clicks "Confirm & send"

**What happens**:

```
CustomerPortal.jsx                          BFF (server.ts)                              Camunda
─────────────────                           ───────────────                              ───────
User submits transfer form
        │
        ▼
POST /api/process/start ──────────────────▶ Validate payload
{                                           Generate referenceNumber
  processId: "money-transfer",              Generate idempotencyKey
  persona: "retail",                                │
  customerId: "FI-100234567",                       ▼
  formData: {                               POST /v2/process-instances ─────────────────▶ payment-transfer.bpmn
    sourceAccount: "FI21...",               {                                              starts via message
    beneficiary: "FI33...",                   processDefinitionId:                                │
    beneficiaryName: "...",                     "payment-transfer",                               ▼
    amount: "49500",                          variables: {                              1. Validate transfer details
    currency: "EUR",                            customerId,                                (service task)
    reference: "Invoice...",                    persona,                                        │
    executionDate: "2026-04-16"                 requestType:                                    ▼
  }                                               "payment-transfer",                  2. DMN: kyc-applicability
}                                               formData: {...},                          → kycRequired? kycScope?
        │                                       referenceNumber,                               │
        ▼                                       submittedAt,                                   ▼
Receives:                                       channel: "web-portal",                 3. IF kycRequired:
{                                               sessionId,                                Call activity → kyc-evaluation
  processInstanceKey: "450...",                 uiContext: {...}                           (runs risk-assessment,
  referenceNumber: "REQ-2026-0412",           }                                            sanctions-screening,
  status: "SUBMITTED"                       }                                              document-collection,
}                                                                                          compliance-review
        │                                                                                  as needed per DMN)
        ▼                                                                                      │
Shows "Transfer submitted"                                                                     ▼
confirmation screen with                                                               4. Gateway: KYC outcome?
reference number                                                                          APPROVED → Execute transfer
                                                                                          REJECTED → Notify rejection
```

**Key mapping**:

| UI field | BPMN variable | Used by |
|---|---|---|
| `formData.amount` | `amount` | `dmn-kyc-applicability` (threshold check), `dmn-risk-score` (amount scoring) |
| `formData.beneficiary` | `beneficiaryName` | `sanctions-screening.bpmn` (screened against sanctions lists) |
| `formData.beneficiaryCountry` | `destinationCountryRisk` | `dmn-kyc-applicability`, `dmn-risk-score` |
| `persona` | `persona` | All DMN tables (retail vs business rules differ) |
| `formData.sourceAccount` | Passed through | `task_execute_transfer` service task |

**BFF change needed**: The current `processId` mapping in `server.ts` sends `processDefinitionId: "money-transfer"` but the BPMN process ID is `payment-transfer`. Update the BFF to map:

```typescript
// In server.ts, add a mapping:
const PROCESS_ID_MAP: Record<string, string> = {
  "money-transfer": "payment-transfer",        // UI name → BPMN process ID
  "loan-application": "loan-application",       // Same
  "customer-details-update": "customer-details-update", // Same
};
```

Or rename the BPMN process to `money-transfer` to match. The architecture document uses `payment-transfer` as the BPMN ID — choose one and be consistent.

---

### 1.2 Apply for Loan

**UI action**: Customer completes 3-step form → clicks "Submit application"

**What happens**:

```
CustomerPortal.jsx                          BFF                                         Camunda
─────────────────                           ───                                         ───────
POST /api/process/start                     POST /v2/process-instances ────────────────▶ loan-application.bpmn
{                                           {                                                  │
  processId: "loan-application",              processDefinitionId:                             ▼
  persona: "business",                          "loan-application",                    1. Validate application
  customerId: "FI-BIZ-00456789",              variables: {                             2. DMN: kyc-applicability
  formData: {                                   customerId,                                → Always FULL for loans
    amount: "150000",                           persona: "business",                           │
    turnover: "2400000",                        requestType:                                   ▼
    purpose: "expansion",                         "loan-application",                  3. Call → kyc-evaluation
    entityType: "limited-company",              formData: {                               (full KYC pipeline)
    contactPerson: "Markus..."                    amount: 150000,                              │
  }                                               ...                                          ▼
}                                               }                                     4. KYC approved?
                                              }                                           YES → Credit assessment
                                            }                                                    │
                                                                                                 ▼
                                                                                       5. DMN: loan-decision-routing
                                                                                          → AUTO_APPROVE / MANUAL / REJECT
                                                                                                 │
                                                                                                 ▼
                                                                                       6. IF MANUAL_UNDERWRITING:
                                                                                          User task created
                                                                                          (underwriting-team)
                                                                                          ← appears in Compliance
                                                                                            Dashboard task list
```

**Key mapping**:

| UI field | BPMN variable | Used by |
|---|---|---|
| `formData.amount` | `amount` | `dmn-loan-decision-routing` (auto-approve threshold), `dmn-risk-score` |
| `formData.turnover` | Part of `formData` | `risk-assessment` fetches from core banking, but portal-declared value used for `dmn-risk-score` inconsistency detection (AI-03) |
| `persona` | `persona` | `dmn-loan-decision-routing` (retail ≤25k auto-approve vs business ≤100k) |
| `formData.entityType` | Part of `formData` | `document-collection` (different docs for Oy vs Ky) |

---

### 1.3 Update Customer Details

**UI action**: Customer edits details form → clicks "Submit changes"

**What happens**:

```
CustomerPortal.jsx                          BFF                                         Camunda
─────────────────                           ───                                         ───────
POST /api/process/start                     POST /v2/process-instances ────────────────▶ customer-details-update.bpmn
{                                           {                                                  │
  processId: "customer-details-update",       processDefinitionId:                             ▼
  persona: "retail",                            "customer-details-update",              1. Validate changes
  customerId: "FI-100234567",                 variables: {                              2. DMN: change-sensitivity
  formData: {                                   ...                                       → sensitivityLevel, requiresKyc
    name: "Elina Virtanen",                     sensitiveFieldChanged:                         │
    email: "new@email.fi",                        "address",    ◄── BFF must                   ▼
    phone: "+358...",                           recentChangeCount: 1 ◄── derive         3. IF requiresKyc:
    address: "New address..."                 }                        these               Call → kyc-evaluation
  }                                         }                                                  │
}                                                                                              ▼
                                                                                       4. KYC approved?
                                                                                          → Verify address/identity
                                                                                          → Apply changes
                                                                                          → Notify customer
```

**BFF enrichment needed**: The `dmn-change-sensitivity` DMN expects `sensitiveFieldChanged` and `recentChangeCount` as inputs. The BFF must derive these before starting the process:

```typescript
// In server.ts process start handler, before calling Camunda:
if (payload.processId === "customer-details-update") {
  // Compare submitted fields against current customer record
  // to determine which sensitive field changed
  const sensitiveField = detectSensitiveFieldChange(payload.formData);
  const recentChanges = await fetchRecentChangeCount(payload.customerId);

  variables.sensitiveFieldChanged = sensitiveField; // "address", "taxResidency", "email", etc.
  variables.recentChangeCount = recentChanges;
}
```

---

### 1.4 Request Status Panel

**UI action**: Customer views "Submitted requests" on overview or "Your requests" page

**Current state**: Uses mock data in `MOCK_REQUESTS`.

**To connect to Camunda**: The BFF already has `POST /api/process/search`. Wire it up:

```typescript
// In CustomerPortal.jsx, replace MOCK_REQUESTS with:
const [requests, setRequests] = useState([]);

useEffect(() => {
  fetch("http://localhost:3001/api/process/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customerId: data.customerId }),
  })
    .then(res => res.json())
    .then(result => {
      // Map Camunda process instance states to UI statuses
      const mapped = (result.items || []).map(inst => ({
        id: inst.variables?.referenceNumber || inst.processInstanceKey,
        type: inst.processDefinitionId.replace(/-/g, " "),
        status: mapCamundaState(inst.state),  // ACTIVE→"In Review", COMPLETED→"Completed"
        date: new Date(inst.startDate).toLocaleDateString("fi-FI"),
        amount: inst.variables?.formData?.amount
          ? `${Number(inst.variables.formData.amount).toLocaleString("fi-FI")} €`
          : null,
      }));
      setRequests(mapped);
    });
}, [persona]);

function mapCamundaState(state) {
  switch (state) {
    case "ACTIVE": return "In Review";
    case "COMPLETED": return "Completed";
    case "CANCELED": return "Cancelled";
    default: return "Submitted";
  }
}
```

---

## Part 2: Compliance Dashboard → BPMN Processes

### 2.1 Dashboard KPIs & Charts

**UI action**: Compliance analyst opens the dashboard

**What happens**:

```
ComplianceDashboard.jsx                     BFF (compliance-routes.ts)                  Camunda
───────────────────────                     ──────────────────────────                  ───────
GET /api/compliance/dashboard ─────────────▶ Parallel queries:
                                              POST /v2/process-instances/search         Search ACTIVE instances
                                                { filter: { state: "ACTIVE" } }             │
                                              POST /v2/process-instances/search         Search COMPLETED instances
                                                { filter: { state: "COMPLETED" } }          │
                                                                                            ▼
                                            For each instance, fetch variables:          Variables set by
                                              POST /v2/variables/search                 kyc-evaluation.bpmn:
                                                { filter: { processInstanceKey,           • riskLevel
                                                  name: "riskLevel" } }                   • riskScore
                                                                                          • flagReason
                                            Aggregate into:                               • complianceState
                                              totalActive, highRisk,                      • auditTrail
◄──────────────────────────────────────────   mediumRisk, resolved, etc.
Dashboard renders charts from
aggregated data
```

**Currently**: The dashboard uses `MOCK_CASES` and `DASHBOARD_STATS`. To connect:

```typescript
// In ComplianceDashboard.jsx, add data fetching:
useEffect(() => {
  api.getDashboardStats().then(stats => {
    if (stats && !stats.message) setDashboardStats(stats);
    // Falls back to MOCK_CASES if BFF returns placeholder
  });
}, []);
```

The key insight is that **every KPI on the compliance dashboard maps to a Camunda query**:

| Dashboard KPI | Camunda Query |
|---|---|
| In-Flight Cases | `POST /v2/process-instances/search` with `state: "ACTIVE"` where variable `riskLevel` exists |
| High Risk count | Same query + filter variable `riskLevel = "HIGH"` |
| Medium Risk count | Same + `riskLevel = "MEDIUM"` |
| Resolved count | `state: "COMPLETED"` instances this week |
| Avg Resolution Time | Computed from `startDate` and `endDate` of completed instances |
| Cases by Status | Group by `complianceState` variable (OPEN/IN_REVIEW/ESCALATED/RESOLVED) |
| Cases by Type | Group by `processDefinitionId` (payment-transfer/loan-application/customer-details-update) |

---

### 2.2 Case List & Filtering

**UI action**: Analyst views and filters the case list

**Data source**: Each case in the list is a **process instance in Camunda** that has been flagged by the `kyc-evaluation` process. Specifically, any instance where `riskLevel` is not `NONE` becomes a compliance case.

```
ComplianceDashboard.jsx                     BFF                                         Camunda
───────────────────────                     ───                                         ───────
POST /api/compliance/cases ────────────────▶ POST /v2/process-instances/search
{                                           Then for each instance:
  riskLevel: "HIGH",                          POST /v2/variables/search
  state: "IN_REVIEW"                            { processInstanceKey, names: [
}                                                 "riskLevel", "riskScore",
                                                  "flagReason", "customerName",
                                                  "complianceState", "assignee",
◄──────────────────────────────────────────       "auditTrail", "recommendedActions"
Cases rendered in table                         ]}
with risk badges and
state pills
```

**How cases get created**: When `kyc-evaluation.bpmn` runs:
1. `risk-assessment` child process calculates `riskScore` via `dmn-risk-score` (COLLECT/SUM)
2. `dmn-risk-level` maps score to HIGH/MEDIUM/LOW/NONE
3. These variables are set on the process instance
4. If `riskLevel` ≠ NONE, the compliance dashboard can find them by querying for instances with that variable

---

### 2.3 Case Detail Drilldown

**UI action**: Analyst clicks a case → sees flag reason, audit trail, recommended actions

**Data mapping**:

| UI element | Source variable | Set by |
|---|---|---|
| **Case ID** | `referenceNumber` | BFF on process start |
| **Risk Level badge** | `riskLevel` | `dmn-risk-level` in `risk-assessment.bpmn` |
| **Risk Score** | `riskScore` | `dmn-risk-score` in `risk-assessment.bpmn` |
| **Flag Reason** | `flagReason` | Composed from `riskFactors` by `risk-assessment.bpmn` service task |
| **Recommended Next Steps** | `recommendedActions` | Set by AI-03 (inconsistency detection) or by a service task based on `riskLevel` and `requestType` |
| **Audit Trail** | `auditTrail` | Accumulated array — each service task in `kyc-evaluation.bpmn` appends entries |
| **Case Metadata** | Multiple variables | `customerId`, `persona`, `requestType` from process start; `processInstanceKey` from Camunda |

**How the audit trail builds up during KYC evaluation**:

```
kyc-evaluation.bpmn execution:

1. risk-assessment completes
   → auditTrail.push({
       timestamp: now,
       actor: "Risk Engine v3.2",
       action: "Risk assessment",
       detail: "Score: 87/100 — HIGH RISK. Factors: amount (25pts), jurisdiction (30pts)..."
     })

2. sanctions-screening completes
   → auditTrail.push({
       timestamp: now,
       actor: "System",
       action: "Sanctions screening",
       detail: "No direct matches found."
     })

3. AI customer summary completes
   → auditTrail.push({
       timestamp: now,
       actor: "AI Context Engine",
       action: "Customer context summarized",
       detail: "Summary generated. Confidence: 0.92"
     })

4. compliance-review user task completed by analyst
   → auditTrail.push({
       timestamp: now,
       actor: "Kaisa Nieminen",
       action: "Compliance review",
       detail: "Approved — risk within acceptable parameters"
     })
```

Each service task in the BPMN should append to the `auditTrail` variable. Implement this in your job workers:

```typescript
// Example job worker for risk-assessment recording:
const auditEntry = {
  timestamp: new Date().toISOString(),
  actor: "Risk Engine v3.2",
  action: "Risk assessment",
  detail: `Score: ${riskScore}/100 — ${riskLevel} RISK. Factors: ${riskFactors.join(", ")}`,
};
// Append to existing trail
const updatedTrail = [...(existingAuditTrail || []), auditEntry];
// Set as output variable
job.complete({ auditTrail: updatedTrail });
```

---

### 2.4 Resolve / Escalate Actions

**UI action**: Analyst clicks "Resolve" or "Escalate" on a case detail

**What happens**:

```
ComplianceDashboard.jsx                     BFF (compliance-routes.ts)                  Camunda
───────────────────────                     ──────────────────────────                  ───────
POST /api/compliance/                       1. Find active user task:
  cases/:key/action ───────────────────────▶   POST /v2/user-tasks/search              compliance-review.bpmn
{                                              { filter: {                              has a user task
  action: "resolve",                             processInstanceKey: key,               "task_compliance_review"
  notes: "Verified source..."                    state: "CREATED"                       waiting for completion
}                                              } }
                                                        │
                                            2. Complete the task:
                                               POST /v2/user-tasks/                     User task completed
                                                 {taskKey}/completion ─────────────────▶ with decision variables
                                               {                                               │
                                                 variables: {                                   ▼
                                                   complianceDecision:                  compliance-review.bpmn
                                                     "APPROVED",                        continues:
                                                   decisionRationale:                   → gw_decision
                                                     "Verified source...",                → APPROVED path
                                                   resolvedBy:                            → Record decision
                                                     "kaisa.nieminen",                    → End
                                                   resolvedAt: "2026-..."                      │
                                                 }                                             ▼
                                               }                                        kyc-evaluation.bpmn
                                                                                        continues after
                                                                                        call_compliance_review:
                                                                                        → dmn-kyc-decision
                                                                                          (uses complianceDecision
                                                                                           = "APPROVED")
                                                                                        → kycOutcome = "APPROVED"
                                                                                               │
                                                                                               ▼
                                                                                        Parent process
                                                                                        (e.g. payment-transfer)
                                                                                        receives kycOutcome
                                                                                        → Executes transfer
```

**This is the critical integration point**: When the compliance analyst resolves or escalates a case in the dashboard, they are completing a **Camunda user task** that was created by `compliance-review.bpmn`. The completion variables flow back through the call activity chain:

```
compliance-review.bpmn (complianceDecision = "APPROVED")
    ↑ completes, returns to
kyc-evaluation.bpmn (receives complianceDecision, feeds into dmn-kyc-decision)
    ↑ completes, returns to
payment-transfer.bpmn (receives kycOutcome = "APPROVED", executes transfer)
```

---

## Part 3: What Needs to Be Built (Job Workers)

The BPMN processes define service tasks with `type` attributes. Each type needs a **job worker** — a piece of code that executes when Camunda activates that task. Here is every service task type across all processes:

### Customer Journey Workers

| Task Type | Purpose | External System |
|---|---|---|
| `validate-transfer-details` | Validate transfer fields, check account exists | Core Banking API |
| `validate-loan-application` | Validate loan form fields | Internal validation |
| `validate-detail-changes` | Validate change request fields | Internal validation |
| `execute-payment-transfer` | Execute the actual transfer | Core Banking API |
| `apply-customer-changes` | Apply detail changes to customer record | Core Banking API |
| `verify-customer-identity` | Verify address/identity via external provider | Address Verification API |
| `run-credit-assessment` | Pull credit score from bureau | Credit Bureau API |
| `send-customer-notification` | Send email/push notification to customer | Notification Service |
| `send-document-request` | Request document upload from customer | Notification Service |
| `send-document-reminder` | Send reminder for overdue documents | Notification Service |
| `record-cancellation` | Record that customer cancelled request | Internal |
| `record-withdrawal` | Record loan withdrawal | Internal |

### Compliance Workers

| Task Type | Purpose | External System |
|---|---|---|
| `fetch-customer-profile` | Fetch customer data for risk assessment | Core Banking / CRM |
| `fetch-transaction-history` | Fetch recent transaction patterns | Core Banking |
| `record-risk-assessment` | Store risk assessment results, append to audit trail | Internal |
| `call-sanctions-api` | Screen against sanctions lists | Sanctions Provider (e.g. Dow Jones, Refinitiv) |
| `call-pep-screening-api` | Screen against PEP lists | PEP Provider |
| `call-adverse-media-api` | Screen against adverse media | Media Screening Provider |
| `aggregate-screening-results` | Combine screening results, count hits | Internal |
| `record-screening-outcome` | Store screening results | Internal |
| `assign-compliance-reviewer` | Assign case to appropriate reviewer based on level | Internal (Tasklist assignment) |
| `record-compliance-decision` | Store compliance decision and rationale | Internal |
| `notify-sla-breach` | Send SLA breach notification to team lead | Notification Service |
| `escalate-sla-breach` | Escalate overdue task | Internal |
| `record-adhoc-trigger` | Record why ad-hoc review was triggered | Internal |
| `prepare-sar-draft` | Draft SAR/STR document | Internal |
| `file-sar-with-fiu` | Submit SAR to Financial Intelligence Unit | FIU Reporting API |
| `update-customer-risk-profile` | Update customer risk status in CRM | CRM / Core Banking |
| `update-customer-kyc-status` | Update KYC status after refresh | Core Banking |
| `fetch-kyc-refresh-cohort` | Query customers due for KYC refresh | Core Banking |
| `generate-batch-report` | Generate batch processing report | Internal |

### AI Workers

| Task Type | Purpose | AI Service |
|---|---|---|
| `ai-customer-context-summary` | Generate analyst briefing from multiple sources (AI-02) | LLM Service |
| `ai-inconsistency-detection` | Cross-reference declared vs actual data (AI-03) | LLM Service |
| `ai-document-extraction` | Extract fields from uploaded documents (AI-01) | Document AI / LLM |
| `ai-generate-case-summary` | Generate case summary for reporting (AI-04) | LLM Service |
| `rule-based-crosscheck` | Fallback: deterministic cross-check when AI unavailable | Internal rules |
| `set-empty-customer-summary` | Fallback: set empty summary when AI unavailable | Internal |
| `create-template-case-summary` | Fallback: template-based summary when AI unavailable | Internal |

---

## Part 4: Variable Flow — End to End Example

Here is the complete variable flow for a high-risk money transfer:

```
1. CUSTOMER PORTAL submits:
   ┌─────────────────────────────────┐
   │ customerId: "FI-100567890"      │
   │ persona: "retail"               │
   │ formData.amount: 49500          │
   │ formData.beneficiary: "DE89..." │
   │ formData.beneficiaryName: "..." │
   │ formData.currency: "EUR"        │
   └─────────────┬───────────────────┘
                 │
2. BFF ENRICHES:
   ┌─────────────┴───────────────────┐
   │ + referenceNumber: "REQ-2026-89"│
   │ + submittedAt: "2026-04-15..."  │
   │ + channel: "web-portal"         │
   │ + sessionId: "sess_abc..."      │
   │ + requestType: "payment-transfer│
   │ + destinationCountryRisk: "HIGH"│◄── BFF looks up country from IBAN
   │ + isNewBeneficiary: true        │◄── BFF checks transaction history
   └─────────────┬───────────────────┘
                 │
3. payment-transfer.bpmn STARTS
                 │
   ▼ dmn-kyc-applicability:
   inputs:  requestType="payment-transfer", amount=49500, destinationCountryRisk="HIGH"
   outputs: kycRequired=true, kycScope="FULL"
                 │
4. kyc-evaluation.bpmn CALLED
                 │
   ▼ risk-assessment.bpmn:
     ▼ dmn-risk-score (COLLECT/SUM):
       amount >= 50000 (retail) → +25
       destinationCountry HIGH → +30
       isNewBeneficiary + high amount → +15
       TOTAL: 70 points
     ▼ dmn-risk-level:
       riskScore=70 → riskLevel="HIGH"
                 │
   ▼ dmn-required-checks:
     riskLevel="HIGH", kycScope="FULL"
     → requiresSanctionsScreening=true
     → requiresDocumentCollection=true
     → requiresPepCheck=true
     → requiresAdverseMedia=true
     → requiresSourceOfFunds=true
                 │
   ▼ PARALLEL EXECUTION:
     ├─ sanctions-screening.bpmn → screeningOutcome="CLEAR"
     ├─ document-collection.bpmn → documentsStatus="COMPLETE"
     ├─ AI customer summary → customerSummary="..."
     └─ AI inconsistency detection → inconsistencies=[]
                 │
   ▼ dmn-review-routing:
     riskLevel="HIGH" → requiresManualReview=true, reviewLevel="SENIOR", reviewSlaHours=24
                 │
   ▼ compliance-review.bpmn:
     → USER TASK CREATED ──────────────────────▶ Appears in COMPLIANCE DASHBOARD
       candidateGroups: "compliance-senior"        as case COMP-2026-0089, HIGH risk
       form: case review with all gathered data
                 │
     ◄── Analyst reviews and approves ◄────────── Analyst clicks "Resolve" in dashboard
       complianceDecision="APPROVED"
                 │
   ▼ dmn-kyc-decision:
     screeningOutcome="CLEAR", complianceDecision="APPROVED", documentsStatus="COMPLETE"
     → kycOutcome="APPROVED", reason="All checks passed, compliance review approved"
                 │
   ▼ AI generate case summary
   ▼ Record audit trail
                 │
5. RETURNS TO payment-transfer.bpmn
   kycOutcome="APPROVED"
   → Execute transfer (service task)
   → Notify customer of success
                 │
6. CUSTOMER PORTAL shows:
   Request status: "Completed" ✓
```

---

## Part 5: Checklist — What to Wire Up

### Immediate (connect UIs to existing BFF endpoints)

- [ ] **Fix process ID mapping**: `money-transfer` in UI → `payment-transfer` in BPMN (or rename one)
- [ ] **Add `sensitiveFieldChanged` derivation** in BFF for customer-details-update
- [ ] **Add `destinationCountryRisk` and `isNewBeneficiary` derivation** in BFF for transfers
- [ ] **Connect request status panel** to `POST /api/process/search` in CustomerPortal
- [ ] **Connect compliance dashboard** to `GET /api/compliance/dashboard` and `POST /api/compliance/cases`

### Short term (deploy BPMN/DMN + build core workers)

- [ ] Deploy all 10 BPMN files and 9 DMN files to Camunda cluster
- [ ] Build validation workers (`validate-transfer-details`, `validate-loan-application`, `validate-detail-changes`)
- [ ] Build notification worker (`send-customer-notification`)
- [ ] Build risk assessment workers (`fetch-customer-profile`, `fetch-transaction-history`, `record-risk-assessment`)
- [ ] Build screening workers (or integrate screening provider SDK)
- [ ] Build compliance assignment worker (`assign-compliance-reviewer`)
- [ ] Build audit trail append logic in each worker

### Medium term (AI + document handling)

- [ ] Build AI workers with fallback logic (each has error boundary → fallback task in BPMN)
- [ ] Build document collection workers + message correlation for uploads
- [ ] Build core banking integration workers (`execute-payment-transfer`, `apply-customer-changes`)

### Long term (periodic + ad-hoc)

- [ ] Deploy `periodic-kyc-refresh.bpmn` with timer schedule
- [ ] Build cohort fetch worker
- [ ] Wire ad-hoc review trigger to external event sources
- [ ] Build SAR filing workflow

---

## Part 6: Message Correlation Reference

These are the messages that the BFF must publish to Camunda to trigger events:

| Message Name | Correlation Key | Published When | Consumed By |
|---|---|---|---|
| `msg-payment-transfer-requested` | `customerId` | Customer submits transfer | `payment-transfer.bpmn` start |
| `msg-loan-application-submitted` | `customerId` | Customer submits loan app | `loan-application.bpmn` start |
| `msg-customer-details-update-requested` | `customerId` | Customer submits changes | `customer-details-update.bpmn` start |
| `msg-transfer-cancelled` | `referenceNumber` | Customer cancels transfer | `payment-transfer.bpmn` event subprocess |
| `msg-loan-withdrawn` | `referenceNumber` | Customer withdraws application | `loan-application.bpmn` event subprocess |
| `msg-documents-uploaded` | `customerId` | Customer uploads documents | `document-collection.bpmn` message catch |
| `msg-adhoc-review-triggered` | `customerId` | External trigger (FIU, tip-off) | `adhoc-compliance-review.bpmn` start |
| `compliance-note` | `processInstanceKey` | Analyst adds note to case | `kyc-evaluation.bpmn` (optional message catch) |

**Note**: The current BFF uses `POST /v2/process-instances` to start processes. For message-start events, you should use `POST /v2/messages/publication` instead:

```typescript
// Starting a process via message (preferred for message start events):
await camundaFetch("/messages/publication", {
  method: "POST",
  body: JSON.stringify({
    name: "msg-payment-transfer-requested",
    correlationKey: customerId,
    variables: { ...allVariables },
  }),
});
```

Alternatively, you can use `POST /v2/process-instances` directly with `processDefinitionId` — both work for starting processes, but message publication is more aligned with the BPMN model and supports correlation for mid-process messages too.
