# OP Financial Group — BPMN/DMN Process Architecture
## Banking Customer Portal with KYC/Compliance Integration

---

## 0. Agentic AI Assessment

### Candidate Process Steps for Agentic AI

| Step | Classification | Rationale |
|---|---|---|
| Document extraction & validation | **Recommended** | Unstructured documents (utility bills, passports, financial statements) require OCR + interpretation. AI excels here. |
| Customer context summarization | **Recommended** | Synthesizing data across CRM, transaction history, previous cases, and external sources for analyst briefing. |
| Inconsistency detection | **Recommended** | Comparing declared income vs. financial registry, cross-referencing addresses, spotting discrepancies humans might miss. |
| Draft customer communications | **Optional** | AI can draft clarification requests or rejection letters, but analyst must review before sending. |
| Propose next-best actions for analysts | **Optional** | Suggesting investigation steps based on case patterns. Useful but analysts must retain full discretion. |
| Generate case summaries | **Recommended** | Auto-generating structured case summaries from audit trail + variables for compliance reporting. |
| Final KYC pass/fail decision | **Not recommended** | Regulated outcome. Must remain deterministic DMN + human approval. |
| Sanctions screening decision | **Not recommended** | Legal requirement for deterministic, auditable screening. AI cannot be sole decision-maker. |
| Mandatory escalation routing | **Not recommended** | Must follow deterministic rules (DMN) to ensure regulatory compliance. |
| Risk score calculation | **Not recommended** | Must be deterministic and auditable via DMN. AI can supplement with anomaly flags but not replace. |

### What Must Remain Deterministic (BPMN/DMN)

- KYC applicability rules (which checks apply to which customer/request type)
- Risk scoring formulas and thresholds
- Document requirement determination
- Sanctions/PEP screening pass/fail
- Escalation routing decisions
- Regulatory reporting triggers
- SLA timers and deadline enforcement

### What Must Remain Human-in-the-Loop

- Final KYC approval/rejection for medium and high risk cases
- Sanctions hit confirmation (false positive vs. true match)
- SAR filing decisions
- Escalation decisions for edge cases
- Customer interview outcomes
- Override of automated decisions

### Agentic AI Step Specifications

#### AI-01: Document Extraction & Validation

- **Purpose**: Extract structured data from uploaded identity documents, proof of address, financial statements
- **Inputs**: Uploaded document (image/PDF), expected document type, customer profile
- **Outputs**: Extracted fields (name, address, dates, amounts), confidence scores per field, validity assessment
- **Guardrails**: Confidence threshold ≥ 0.85 for auto-acceptance; below threshold routes to manual review
- **Human oversight**: All extractions for HIGH risk cases require human verification; any field below confidence threshold requires analyst confirmation
- **Audit trail**: Store original document, extracted fields, confidence scores, model version, timestamp
- **Fallback**: If confidence < 0.60 or extraction fails, route directly to manual document review task

#### AI-02: Customer Context Summarization

- **Purpose**: Generate a concise briefing from multiple data sources for compliance analysts
- **Inputs**: Customer profile, transaction history, previous compliance cases, screening results, external data
- **Outputs**: Structured summary (key facts, risk indicators, timeline, relationships), flagged anomalies
- **Guardrails**: Summary must reference specific source data; no speculative conclusions; factual statements only
- **Human oversight**: Summary is informational input to analyst, never used as sole basis for decision
- **Audit trail**: Store summary text, source references, model version, generation timestamp
- **Fallback**: If generation fails, analyst proceeds with raw data views (standard operating procedure)

#### AI-03: Inconsistency Detection

- **Purpose**: Cross-reference declared customer information against external sources and internal records
- **Inputs**: Customer-declared data (income, address, employment), external registry data, transaction patterns
- **Outputs**: List of inconsistencies with severity rating, supporting evidence, suggested investigation points
- **Guardrails**: Only flag inconsistencies with supporting evidence; severity must map to predefined categories
- **Human oversight**: All flagged inconsistencies require analyst review; AI flags are advisory only
- **Audit trail**: Store all comparisons made, data sources used, inconsistencies found, model version
- **Fallback**: If AI service unavailable, standard rule-based cross-checks proceed (DMN-driven)

#### AI-04: Case Summary Generation

- **Purpose**: Auto-generate structured compliance case summaries from audit trail and process variables
- **Inputs**: Complete audit trail, process variables, screening results, analyst notes, decision outcomes
- **Outputs**: Structured case summary document suitable for regulatory reporting and internal records
- **Guardrails**: Must include all mandatory fields per regulatory template; no omission of adverse findings
- **Human oversight**: Analyst reviews and approves generated summary before finalization
- **Audit trail**: Store generated summary, template version, review/approval status, final version
- **Fallback**: If generation fails, analyst completes summary manually using structured template

---

## 1. Overall Architecture

### Parent BPMN Processes (Customer-Facing Journeys)

| Process ID | Description | Trigger |
|---|---|---|
| `payment-transfer` | Customer initiates a money transfer | Portal form submission |
| `loan-application` | Customer applies for a loan/financing | Portal form submission |
| `customer-details-update` | Customer changes contact/address/tax details | Portal form submission |

### Child BPMN Processes (Reusable Compliance Flows)

| Process ID | Description | Called By |
|---|---|---|
| `kyc-evaluation` | Orchestrates the full KYC/compliance evaluation for any request | All 3 parent processes |
| `document-collection` | Collects and validates required documents from customer | `kyc-evaluation` |
| `sanctions-screening` | Runs sanctions, PEP, and adverse media screening | `kyc-evaluation` |
| `compliance-review` | Human compliance analyst review and decision | `kyc-evaluation` |
| `risk-assessment` | Calculates risk score and determines review path | `kyc-evaluation` |

### Standalone Processes (Periodic/Ad-hoc)

| Process ID | Description | Trigger |
|---|---|---|
| `periodic-kyc-refresh` | Annual/periodic KYC refresh for existing customers | Timer (scheduled) |
| `adhoc-compliance-review` | Ad-hoc compliance review triggered by external event | Message/signal event |

### Call Hierarchy

```
payment-transfer
  └── kyc-evaluation
        ├── risk-assessment
        ├── sanctions-screening
        ├── document-collection
        └── compliance-review

loan-application
  └── kyc-evaluation
        ├── risk-assessment
        ├── sanctions-screening
        ├── document-collection
        └── compliance-review

customer-details-update
  └── kyc-evaluation
        ├── risk-assessment
        ├── sanctions-screening
        ├── document-collection
        └── compliance-review

periodic-kyc-refresh (standalone, timer-triggered)
  └── kyc-evaluation (same child process)

adhoc-compliance-review (standalone, message-triggered)
  └── kyc-evaluation (same child process)
```

---

## 2. BPMN Process Definitions

### 2.1 Payment Transfer (`payment-transfer`)

- **Purpose**: Orchestrate an end-to-end payment transfer from customer submission through compliance to execution
- **Start event**: Message start (`msg-payment-transfer-requested`)
- **End states**: Transfer Executed, Transfer Rejected, Transfer Cancelled
- **Scope**: Both retail and corporate
- **Execution**: Long-running, human-in-the-loop (if compliance review needed)
- **Major tasks**:
  1. Validate transfer details (service task)
  2. DMN: Determine KYC applicability (`dmn-kyc-applicability`)
  3. Call activity: `kyc-evaluation` (if applicable)
  4. Gateway: KYC outcome?
  5. Execute transfer (service task) — if approved
  6. Notify customer of outcome (service task)
- **Variables in**: `customerId`, `persona`, `formData` (sourceAccount, beneficiary, amount, currency, reference, executionDate), `channel`, `sessionId`
- **Variables out**: `transferStatus`, `kycOutcome`, `referenceNumber`, `processedAt`

### 2.2 Loan Application (`loan-application`)

- **Purpose**: Orchestrate loan/financing application from submission through compliance and credit assessment
- **Start event**: Message start (`msg-loan-application-submitted`)
- **End states**: Application Approved, Application Rejected, Application Withdrawn
- **Scope**: Both retail and corporate (different form fields, same flow structure)
- **Execution**: Long-running, human-in-the-loop
- **Major tasks**:
  1. Validate application data (service task)
  2. DMN: Determine KYC applicability (`dmn-kyc-applicability`)
  3. Call activity: `kyc-evaluation`
  4. Gateway: KYC outcome?
  5. Credit assessment (service task — external credit bureau)
  6. DMN: Loan decision routing (`dmn-loan-decision-routing`)
  7. Conditional: Manual underwriting review (user task) for amounts above threshold
  8. Notify customer of decision (service task)
- **Variables in**: `customerId`, `persona`, `formData` (amount, term, purpose, income/turnover, entityType), `channel`
- **Variables out**: `applicationStatus`, `kycOutcome`, `creditScore`, `approvedAmount`, `referenceNumber`

### 2.3 Customer Details Update (`customer-details-update`)

- **Purpose**: Process customer contact/address/tax residency changes with compliance checks
- **Start event**: Message start (`msg-customer-details-update-requested`)
- **End states**: Details Updated, Update Rejected, Update Pending Verification
- **Scope**: Both retail and corporate
- **Execution**: Long-running (verification may take days)
- **Major tasks**:
  1. Validate submitted changes (service task)
  2. DMN: Determine change sensitivity (`dmn-change-sensitivity`)
  3. Conditional: If sensitive change (address to PO Box, tax residency change, etc.) → Call activity: `kyc-evaluation`
  4. Address/identity verification (service task — external provider)
  5. Apply changes to core banking (service task)
  6. Notify customer (service task)
- **Variables in**: `customerId`, `persona`, `formData` (name, email, phone, address, taxResidency, etc.), `channel`
- **Variables out**: `updateStatus`, `kycOutcome`, `verificationResult`, `referenceNumber`

### 2.4 KYC Evaluation (`kyc-evaluation`) — Reusable Child

- **Purpose**: Central KYC/compliance orchestration called by all customer journeys
- **Start event**: None start (called via call activity)
- **End states**: KYC Approved, KYC Rejected, KYC Escalated
- **Scope**: Shared (behavior varies by DMN rules based on `persona` and `requestType`)
- **Execution**: Long-running, conditionally human-in-the-loop
- **Major tasks**:
  1. Call activity: `risk-assessment`
  2. DMN: Determine required checks (`dmn-required-checks`)
  3. Parallel gateway (run applicable checks concurrently):
     a. Call activity: `sanctions-screening`
     b. Call activity: `document-collection` (if documents required)
     c. AI service task: Customer context summarization (AI-02)
     d. AI service task: Inconsistency detection (AI-03)
  4. Join parallel gateway
  5. DMN: Determine review path (`dmn-review-routing`)
  6. Conditional: Call activity: `compliance-review` (if manual review required)
  7. DMN: Final KYC decision (`dmn-kyc-decision`)
  8. AI service task: Generate case summary (AI-04)
- **Variables in**: `customerId`, `persona`, `requestType`, `formData`, `riskContext`
- **Variables out**: `kycOutcome` (APPROVED/REJECTED/ESCALATED), `riskLevel`, `riskScore`, `flagReason`, `auditTrail`, `complianceDecision`

### 2.5 Risk Assessment (`risk-assessment`) — Reusable Child

- **Purpose**: Calculate risk score based on customer profile, request type, and context
- **Start event**: None start
- **End states**: Risk Assessed
- **Scope**: Shared
- **Execution**: Synchronous (fast, automated)
- **Major tasks**:
  1. Fetch customer profile from core banking (service task)
  2. Fetch transaction history summary (service task)
  3. DMN: Calculate risk score (`dmn-risk-score`)
  4. DMN: Determine risk level from score (`dmn-risk-level`)
- **Variables in**: `customerId`, `persona`, `requestType`, `formData`
- **Variables out**: `riskScore`, `riskLevel` (HIGH/MEDIUM/LOW/NONE), `riskFactors`

### 2.6 Sanctions Screening (`sanctions-screening`) — Reusable Child

- **Purpose**: Run customer and beneficiary against sanctions, PEP, and adverse media lists
- **Start event**: None start
- **End states**: Screening Clear, Screening Hit, Screening Error
- **Scope**: Shared
- **Execution**: Synchronous for automated screening; long-running if hit requires review
- **Major tasks**:
  1. Call sanctions API (service task — external provider)
  2. Call PEP screening API (service task)
  3. Call adverse media screening API (service task)
  4. Aggregate screening results (service task)
  5. Gateway: Any hits?
  6. If hits → User task: Review screening hits (compliance analyst confirms true/false positive)
  7. Record screening outcome (service task)
- **Variables in**: `customerId`, `persona`, `customerName`, `beneficiaryName`, `beneficiaryCountry`
- **Variables out**: `screeningOutcome` (CLEAR/HIT_CONFIRMED/HIT_FALSE_POSITIVE/ERROR), `screeningDetails`, `screeningTimestamp`

### 2.7 Document Collection (`document-collection`) — Reusable Child

- **Purpose**: Determine required documents, request them from customer, validate uploads
- **Start event**: None start
- **End states**: Documents Complete, Documents Incomplete (timeout), Collection Cancelled
- **Scope**: Shared
- **Execution**: Long-running (customer may take days to upload)
- **Major tasks**:
  1. DMN: Determine required documents (`dmn-document-requirements`)
  2. Send document request to customer (service task — notification)
  3. Timer boundary event: Document upload deadline (configurable, e.g. 14 days)
  4. Receive uploaded documents (message intermediate catch event)
  5. AI service task: Extract and validate documents (AI-01)
  6. Gateway: All documents valid?
  7. If incomplete → Send reminder (service task), loop back to wait
  8. If timeout → Escalate to analyst
- **Variables in**: `customerId`, `persona`, `requestType`, `riskLevel`
- **Variables out**: `documentsStatus` (COMPLETE/INCOMPLETE/TIMEOUT), `uploadedDocuments`, `validationResults`

### 2.8 Compliance Review (`compliance-review`) — Reusable Child

- **Purpose**: Human compliance analyst reviews case and makes decision
- **Start event**: None start
- **End states**: Review Approved, Review Rejected, Review Escalated
- **Scope**: Shared
- **Execution**: Human-in-the-loop
- **Major tasks**:
  1. Assign to compliance team (based on risk level and request type)
  2. User task: Review compliance case (compliance analyst)
     - Embedded form with case summary, screening results, documents, risk score, AI-generated context
  3. Gateway: Analyst decision?
  4. If escalated → User task: Senior compliance review
  5. Timer boundary event: SLA (e.g. 48 hours for HIGH risk, 5 days for MEDIUM)
  6. Record decision and rationale (service task)
- **Variables in**: `customerId`, `persona`, `requestType`, `riskLevel`, `riskScore`, `screeningOutcome`, `documentsStatus`, `customerSummary`, `inconsistencies`
- **Variables out**: `complianceDecision` (APPROVED/REJECTED/ESCALATED), `decisionRationale`, `reviewedBy`, `reviewTimestamp`

### 2.9 Periodic KYC Refresh (`periodic-kyc-refresh`) — Standalone

- **Purpose**: Annual/periodic re-evaluation of existing customer KYC status
- **Start event**: Timer start (configurable schedule, e.g. annual per customer cohort)
- **End states**: Refresh Complete, Refresh Escalated, Customer Offboarded
- **Scope**: Both retail and corporate
- **Execution**: Long-running, batch-initiated
- **Major tasks**:
  1. Fetch customer cohort due for refresh (service task)
  2. Multi-instance subprocess: For each customer:
     a. Call activity: `kyc-evaluation` (with `requestType = "periodic-refresh"`)
     b. Update customer KYC status (service task)
     c. If failed → Flag for manual follow-up
  3. Generate batch report (service task)
- **Variables in**: `refreshCohort`, `refreshDate`, `refreshType`
- **Variables out**: `refreshResults`, `escalatedCustomers`, `completedCount`

### 2.10 Ad-hoc Compliance Review (`adhoc-compliance-review`) — Standalone

- **Purpose**: Triggered by external events (regulatory alert, tip-off, media report, FIU request)
- **Start event**: Message start (`msg-adhoc-review-triggered`)
- **End states**: Review Complete, Escalated to Authorities, No Action Required
- **Scope**: Both retail and corporate
- **Execution**: Long-running, always human-in-the-loop
- **Major tasks**:
  1. Record trigger reason and source (service task)
  2. Call activity: `kyc-evaluation` (with `requestType = "adhoc-review"`)
  3. User task: Senior compliance assessment
  4. Gateway: Outcome?
  5. If report to authorities → Prepare SAR/STR (service task + user task)
  6. Update customer risk profile (service task)
  7. AI service task: Generate case summary (AI-04)
- **Variables in**: `customerId`, `triggerReason`, `triggerSource`, `urgencyLevel`
- **Variables out**: `reviewOutcome`, `actionsRequired`, `reportFiled`

---

## 3. DMN Decision Definitions

### 3.1 KYC Applicability (`dmn-kyc-applicability`)

- **Purpose**: Determine whether a customer request requires KYC evaluation
- **Inputs**: `requestType`, `persona`, `amount`, `destinationCountry`, `isNewBeneficiary`
- **Outputs**: `kycRequired` (boolean), `kycScope` (FULL/SIMPLIFIED/NONE)
- **Hit policy**: FIRST
- **Sample rules**:

| requestType | persona | amount | destinationCountry | kycRequired | kycScope |
|---|---|---|---|---|---|
| payment-transfer | any | > 15000 | any | true | FULL |
| payment-transfer | any | any | HIGH_RISK_LIST | true | FULL |
| payment-transfer | any | any | any (new beneficiary) | true | SIMPLIFIED |
| loan-application | any | any | any | true | FULL |
| customer-details-update | any | — | — (tax residency change) | true | FULL |
| customer-details-update | any | — | — (address to PO Box) | true | SIMPLIFIED |
| customer-details-update | any | — | — (email/phone only) | false | NONE |

- **Invoked from**: All 3 parent processes, before `kyc-evaluation` call activity

### 3.2 Required Checks (`dmn-required-checks`)

- **Purpose**: Determine which compliance checks must run for this KYC evaluation
- **Inputs**: `requestType`, `persona`, `riskLevel`, `kycScope`, `customerAge` (account age), `lastKycDate`
- **Outputs**: `requiresSanctionsScreening`, `requiresDocumentCollection`, `requiresPepCheck`, `requiresAdverseMedia`, `requiresSourceOfFunds`
- **Hit policy**: COLLECT (multiple rules can fire)
- **Sample rules**:

| riskLevel | kycScope | Sanctions | Documents | PEP | Adverse Media | Source of Funds |
|---|---|---|---|---|---|---|
| HIGH | FULL | true | true | true | true | true |
| MEDIUM | FULL | true | true | true | false | false |
| LOW | FULL | true | false | true | false | false |
| any | SIMPLIFIED | true | false | false | false | false |

- **Invoked from**: `kyc-evaluation`, after `risk-assessment`

### 3.3 Risk Score (`dmn-risk-score`)

- **Purpose**: Calculate a numeric risk score (0-100) based on multiple factors
- **Inputs**: `persona`, `requestType`, `amount`, `destinationCountry`, `customerAccountAge`, `transactionFrequency`, `previousFlags`, `beneficiaryRelationship`
- **Outputs**: `riskScore` (integer 0-100), `riskFactors` (list of contributing factors)
- **Hit policy**: COLLECT (SUM)
- **Sample rules** (additive scoring):

| Condition | Points |
|---|---|
| amount > 50000 (retail) | +25 |
| amount > 200000 (corporate) | +20 |
| destinationCountry in HIGH_RISK_LIST | +30 |
| customerAccountAge < 6 months | +15 |
| previousFlags > 0 | +20 |
| new beneficiary + high amount | +15 |
| transactionFrequency anomaly | +20 |

- **Invoked from**: `risk-assessment`

### 3.4 Risk Level (`dmn-risk-level`)

- **Purpose**: Map numeric risk score to categorical risk level
- **Inputs**: `riskScore`
- **Outputs**: `riskLevel` (HIGH/MEDIUM/LOW/NONE)
- **Hit policy**: FIRST
- **Sample rules**:

| riskScore | riskLevel |
|---|---|
| ≥ 70 | HIGH |
| ≥ 40 | MEDIUM |
| ≥ 15 | LOW |
| < 15 | NONE |

- **Invoked from**: `risk-assessment`

### 3.5 Document Requirements (`dmn-document-requirements`)

- **Purpose**: Determine which documents must be collected from the customer
- **Inputs**: `requestType`, `persona`, `riskLevel`, `changeType` (for details update)
- **Outputs**: `requiredDocuments` (list), `documentDeadlineDays`
- **Hit policy**: COLLECT
- **Sample rules**:

| requestType | persona | riskLevel | requiredDocuments | deadlineDays |
|---|---|---|---|---|
| loan-application | retail | any | proof_of_income, proof_of_identity | 14 |
| loan-application | business | any | financial_statements, proof_of_registration, proof_of_identity | 14 |
| payment-transfer | any | HIGH | source_of_funds, proof_of_identity | 7 |
| customer-details-update | any | any (address) | proof_of_address | 14 |
| customer-details-update | any | any (tax residency) | tax_residency_certificate | 21 |

- **Invoked from**: `document-collection`

### 3.6 Review Routing (`dmn-review-routing`)

- **Purpose**: Determine whether manual compliance review is needed and at what level
- **Inputs**: `riskLevel`, `screeningOutcome`, `documentsStatus`, `requestType`, `amount`, `inconsistenciesFound`
- **Outputs**: `requiresManualReview` (boolean), `reviewLevel` (STANDARD/SENIOR/HEAD_OF_COMPLIANCE), `reviewSlaHours`
- **Hit policy**: FIRST
- **Sample rules**:

| riskLevel | screeningOutcome | requiresManualReview | reviewLevel | reviewSlaHours |
|---|---|---|---|---|
| any | HIT_CONFIRMED | true | HEAD_OF_COMPLIANCE | 4 |
| HIGH | any | true | SENIOR | 24 |
| MEDIUM | any | true | STANDARD | 48 |
| LOW | CLEAR | false | — | — |
| any | any (inconsistencies) | true | STANDARD | 48 |

- **Invoked from**: `kyc-evaluation`

### 3.7 KYC Decision (`dmn-kyc-decision`)

- **Purpose**: Deterministic final KYC decision based on all gathered evidence
- **Inputs**: `riskLevel`, `screeningOutcome`, `documentsStatus`, `complianceDecision` (from manual review), `inconsistencyCount`
- **Outputs**: `kycOutcome` (APPROVED/REJECTED/ESCALATED), `kycDecisionReason`
- **Hit policy**: FIRST
- **Sample rules**:

| screeningOutcome | complianceDecision | documentsStatus | kycOutcome | reason |
|---|---|---|---|---|
| HIT_CONFIRMED | REJECTED | any | REJECTED | Sanctions match confirmed |
| any | REJECTED | any | REJECTED | Compliance review rejected |
| any | any | TIMEOUT | REJECTED | Required documents not provided |
| CLEAR | APPROVED | COMPLETE | APPROVED | All checks passed |
| CLEAR | — (no review needed) | COMPLETE | APPROVED | Low risk, automated approval |
| any | ESCALATED | any | ESCALATED | Escalated for further investigation |

- **Invoked from**: `kyc-evaluation`

### 3.8 Change Sensitivity (`dmn-change-sensitivity`)

- **Purpose**: Classify customer detail changes by compliance sensitivity
- **Inputs**: `changedFields` (list), `persona`, `previousChangeCount` (last 90 days)
- **Outputs**: `sensitivityLevel` (HIGH/MEDIUM/LOW), `requiresKyc` (boolean)
- **Hit policy**: FIRST
- **Sample rules**:

| changedFields contains | previousChangeCount | sensitivityLevel | requiresKyc |
|---|---|---|---|
| taxResidency | any | HIGH | true |
| address (to P.O. Box) | any | MEDIUM | true |
| address | > 2 in 90 days | MEDIUM | true |
| address | ≤ 2 | LOW | false |
| email, phone only | any | LOW | false |

- **Invoked from**: `customer-details-update`

### 3.9 Loan Decision Routing (`dmn-loan-decision-routing`)

- **Purpose**: Route loan applications to appropriate decision path
- **Inputs**: `persona`, `amount`, `creditScore`, `kycOutcome`, `debtRatio`
- **Outputs**: `decisionPath` (AUTO_APPROVE/MANUAL_UNDERWRITING/AUTO_REJECT), `underwritingLevel`
- **Hit policy**: FIRST
- **Invoked from**: `loan-application`

---

## 4. Variable Model (Canonical Data Model)

### Core Variables (all processes)

```
customerId          : string    — Unique customer identifier
persona             : string    — "retail" | "business"
requestType         : string    — "payment-transfer" | "loan-application" | "customer-details-update" | "periodic-refresh" | "adhoc-review"
channel             : string    — "web-portal" | "mobile" | "api"
sessionId           : string    — Frontend session identifier
referenceNumber     : string    — Human-readable request reference
submittedAt         : string    — ISO 8601 timestamp
formData            : object    — Request-specific form payload
```

### KYC/Compliance Variables

```
kycRequired         : boolean
kycScope            : string    — "FULL" | "SIMPLIFIED" | "NONE"
riskScore           : integer   — 0-100
riskLevel           : string    — "HIGH" | "MEDIUM" | "LOW" | "NONE"
riskFactors         : list      — Contributing risk factors
kycOutcome          : string    — "APPROVED" | "REJECTED" | "ESCALATED"
kycDecisionReason   : string
flagReason          : string    — Human-readable explanation of why flagged
```

### Screening Variables

```
screeningOutcome    : string    — "CLEAR" | "HIT_CONFIRMED" | "HIT_FALSE_POSITIVE" | "ERROR"
screeningDetails    : object    — Detailed screening results
screeningTimestamp  : string
sanctionsHits       : list
pepHits             : list
adverseMediaHits    : list
```

### Document Variables

```
requiredDocuments   : list      — Document types required
uploadedDocuments   : list      — Documents received
documentsStatus     : string    — "COMPLETE" | "INCOMPLETE" | "TIMEOUT"
validationResults   : object    — Per-document validation outcome
documentDeadline    : string    — ISO 8601 deadline
```

### Review Variables

```
complianceDecision  : string    — "APPROVED" | "REJECTED" | "ESCALATED"
decisionRationale   : string
reviewedBy          : string
reviewLevel         : string    — "STANDARD" | "SENIOR" | "HEAD_OF_COMPLIANCE"
reviewTimestamp     : string
reviewSlaHours      : integer
```

### AI Variables

```
customerSummary     : string    — AI-generated context summary (AI-02)
inconsistencies     : list      — AI-detected inconsistencies (AI-03)
aiConfidence        : float     — Confidence score from AI processing
documentExtractions : object    — AI-extracted document fields (AI-01)
caseSummary         : string    — AI-generated case summary (AI-04)
```

### Audit Trail Variable

```
auditTrail          : list of {
  timestamp         : string
  actor             : string    — "System" | "Risk Engine" | analyst name
  action            : string
  detail            : string
}
```

---

## 5. Human Task Model

| Task ID | Task Name | Created When | Candidate Group | SLA |
|---|---|---|---|---|
| `task-review-screening-hit` | Review Screening Hit | Sanctions/PEP/adverse media hit detected | `compliance-screening` | 4 hours |
| `task-compliance-review` | Review Compliance Case | Manual review required per DMN routing | `compliance-team` | Per `reviewSlaHours` |
| `task-senior-compliance-review` | Senior Compliance Review | Escalation from standard review | `compliance-senior` | 24 hours |
| `task-head-compliance-review` | Head of Compliance Review | Confirmed sanctions hit or critical escalation | `compliance-head` | 4 hours |
| `task-manual-document-review` | Review Uploaded Documents | AI extraction confidence below threshold | `compliance-documents` | 48 hours |
| `task-manual-underwriting` | Manual Loan Underwriting | Loan amount above auto-approve threshold | `underwriting-team` | 72 hours |
| `task-prepare-sar` | Prepare SAR Filing | SAR/STR filing required | `compliance-reporting` | 24 hours |
| `task-customer-interview` | Conduct Customer Interview | Structuring or high-risk pattern detected | `compliance-senior` | 72 hours |

---

## 6. Error and Exception Model

### Technical Failures

- **External API failures** (sanctions provider, credit bureau, core banking): Retry 3 times with exponential backoff (Camunda job retry mechanism). After exhaustion, create incident for operator intervention.
- **AI service failures**: Fallback to manual processing path. AI steps have error boundary events that route to non-AI alternatives.
- **Message correlation failures**: Dead letter handling via error event subprocess.

### Business Exceptions

- **Document upload timeout**: Timer boundary event (configurable per DMN). On timeout, send final reminder → wait 48h → mark TIMEOUT → feed into KYC decision DMN (which rejects).
- **Screening provider timeout**: Timer boundary event (30 min). On timeout, retry once → if still failing, flag for manual screening by analyst.
- **Customer cancellation**: Message intermediate catch event on parent process. Cancels child processes via termination propagation.

### Escalation

- **SLA breach on user tasks**: Non-interrupting timer boundary events. On SLA breach:
  1. First escalation: Notify team lead
  2. Second escalation (2x SLA): Re-assign to senior reviewer
  3. Third escalation (3x SLA): Notify Head of Compliance

### Compensation

- **Transfer executed but later flagged**: Compensation event on payment execution. Triggers reversal/hold process.

---

## 7. Periodic and Ad-hoc Review Model

### Annual Tax Residency / KYC Refresh

- **Modeled as**: Separate standalone process (`periodic-kyc-refresh`)
- **Rationale**: Periodic reviews are batch-oriented, timer-triggered, and not tied to a specific customer transaction. Embedding them as event subprocesses in transactional flows would conflate concerns.
- **Trigger**: Timer start event with cron expression (e.g., monthly batch, processing customers whose last KYC is older than 12 months)
- **Approach**: Multi-instance subprocess iterating over customer cohort, each instance calling the shared `kyc-evaluation` child process with `requestType = "periodic-refresh"`

### Ad-hoc Compliance Review

- **Modeled as**: Separate standalone process (`adhoc-compliance-review`)
- **Rationale**: Triggered by unpredictable external events (FIU request, media report, whistleblower tip). Requires its own lifecycle independent of customer transactions.
- **Trigger**: Message start event (`msg-adhoc-review-triggered`), correlated by `customerId`
- **Approach**: Always routes through full KYC evaluation and always includes senior human review

### When to Use Event Subprocess Instead

Use event subprocesses only for:
- **Customer cancellation** during an active flow (interrupting message event subprocess on parent)
- **Regulatory freeze** orders that must immediately halt all processing for a customer (interrupting signal event subprocess)
- These are cross-cutting concerns that affect an active process instance, not independent lifecycle events

---

## 8. Deliverables

### BPMN Files

| File | Process ID | Type |
|---|---|---|
| `payment-transfer.bpmn` | `payment-transfer` | Parent |
| `loan-application.bpmn` | `loan-application` | Parent |
| `customer-details-update.bpmn` | `customer-details-update` | Parent |
| `kyc-evaluation.bpmn` | `kyc-evaluation` | Child (shared) |
| `risk-assessment.bpmn` | `risk-assessment` | Child (shared) |
| `sanctions-screening.bpmn` | `sanctions-screening` | Child (shared) |
| `document-collection.bpmn` | `document-collection` | Child (shared) |
| `compliance-review.bpmn` | `compliance-review` | Child (shared) |
| `periodic-kyc-refresh.bpmn` | `periodic-kyc-refresh` | Standalone |
| `adhoc-compliance-review.bpmn` | `adhoc-compliance-review` | Standalone |

### DMN Files

| File | Decision ID | Type |
|---|---|---|
| `kyc-applicability.dmn` | `dmn-kyc-applicability` | Decision table |
| `required-checks.dmn` | `dmn-required-checks` | Decision table |
| `risk-score.dmn` | `dmn-risk-score` | Decision table |
| `risk-level.dmn` | `dmn-risk-level` | Decision table |
| `document-requirements.dmn` | `dmn-document-requirements` | Decision table |
| `review-routing.dmn` | `dmn-review-routing` | Decision table |
| `kyc-decision.dmn` | `dmn-kyc-decision` | Decision table |
| `change-sensitivity.dmn` | `dmn-change-sensitivity` | Decision table |
| `loan-decision-routing.dmn` | `dmn-loan-decision-routing` | Decision table |

### Forms

| Form | Used By |
|---|---|
| `form-compliance-review.form` | `task-compliance-review` |
| `form-screening-hit-review.form` | `task-review-screening-hit` |
| `form-document-review.form` | `task-manual-document-review` |
| `form-loan-underwriting.form` | `task-manual-underwriting` |
| `form-sar-preparation.form` | `task-prepare-sar` |

### API Contracts

| Endpoint | Direction | Purpose |
|---|---|---|
| `POST /api/process/start` | Frontend → BFF | Start any customer journey |
| `POST /api/compliance/cases` | Dashboard → BFF | Search compliance cases |
| `POST /api/tasks/search` | Dashboard → BFF | Search user tasks |
| `POST /api/tasks/:key/complete` | Dashboard → BFF | Complete user task |
| Sanctions API | BFF → External | Screen against sanctions lists |
| Credit Bureau API | BFF → External | Credit assessment |
| Core Banking API | BFF → External | Execute transfers, apply updates |
| Document Verification API | BFF → External | Verify identity documents |
