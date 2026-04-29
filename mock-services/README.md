# OP Mock Services API

Simulates all 15 external service groups (44 BPMN service task types) needed to run the compliance process architecture end-to-end without real external dependencies.

## Quick Start

```bash
npm install
npm start          # http://localhost:4000 (realistic 50-800ms delays)
npm run fast       # http://localhost:4000 (no delays — instant responses)
npm run dev        # with --watch for hot reload
```

Visit `http://localhost:4000` for the full endpoint index.

## B2B Sample Payload Endpoints

The server now exposes dedicated B2B onboarding sample payload routes backed by:

- `b2b-onboarding-sample-payloads (2).json`

Swagger/OpenAPI file for these routes:

- `swagger-b2b.yaml`

### Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/b2b/payloads` | GET | Returns the full B2B sample payload file |
| `/api/b2b/process-start` | GET | Returns message-start payload sample |
| `/api/b2b/service-tasks` | GET | Lists all B2B service task keys |
| `/api/b2b/service-tasks/:taskKey` | GET | Returns sample input/output for one service task |
| `/api/b2b/service-tasks/:taskKey/mock` | POST | Returns mocked execution result for one task |
| `/api/b2b/messages` | GET | Returns all B2B mid-process message payloads |
| `/api/b2b/messages/:messageKey` | GET | Returns one message correlation payload |
| `/api/b2b/dmn` | GET | Returns all B2B DMN input/output samples |
| `/api/b2b/dmn/:decisionKey` | GET | Returns one B2B DMN sample |

### Quick curl examples

```bash
# 1) Full B2B payload document
curl -s http://localhost:4000/api/b2b/payloads | python3 -m json.tool

# 2) Process start sample
curl -s http://localhost:4000/api/b2b/process-start | python3 -m json.tool

# 3) List available B2B service task keys
curl -s http://localhost:4000/api/b2b/service-tasks | python3 -m json.tool

# 4) Fetch a specific task payload
curl -s http://localhost:4000/api/b2b/service-tasks/validate-documents-rule-based | python3 -m json.tool

# 5) Mock-execute a specific task using sample input
curl -s -X POST \
    http://localhost:4000/api/b2b/service-tasks/validate-documents-rule-based/mock \
    -H "Content-Type: application/json" \
    -d '{}' | python3 -m json.tool

# 6) Fetch message correlation payloads
curl -s http://localhost:4000/api/b2b/messages | python3 -m json.tool

# 7) Fetch one message correlation payload
curl -s http://localhost:4000/api/b2b/messages/documentsUploaded | python3 -m json.tool

# 8) Fetch all B2B DMN samples
curl -s http://localhost:4000/api/b2b/dmn | python3 -m json.tool

# 9) Fetch one B2B DMN sample
curl -s http://localhost:4000/api/b2b/dmn/dmn-b2b-risk-tier | python3 -m json.tool
```

## Endpoint → BPMN Service Task Mapping

| # | Endpoint | Method | BPMN Service Task Types |
|---|---|---|---|
| 1 | `/api/customers/:customerId` | GET | `fetch-customer-profile` |
| 2 | `/api/customers/:customerId/transactions` | GET | `fetch-transaction-history` |
| 2b | `/api/transactions/analyze` | POST | `analyze-transaction-patterns` |
| 3 | `/api/screening/sanctions` | POST | `call-sanctions-api` |
| 4 | `/api/screening/pep` | POST | `call-pep-screening-api` |
| 5 | `/api/screening/adverse-media` | POST | `call-adverse-media-api` |
| 6 | `/api/registry/company/:businessId` | GET | `query-trade-register` |
| 7 | `/api/credit/assessment` | POST | `run-credit-assessment`, `query-credit-bureau` |
| 8 | `/api/verification/identity` | POST | `verify-customer-identity` |
| 9 | `/api/ai/extract-document` | POST | `ai-document-extraction` |
| 10a | `/api/ai/customer-summary` | POST | `ai-customer-context-summary` |
| 10b | `/api/ai/detect-inconsistencies` | POST | `ai-inconsistency-detection` |
| 10c | `/api/ai/case-summary` | POST | `ai-generate-case-summary` |
| 11a | `/api/banking/transfer` | POST | `execute-payment-transfer` |
| 11b | `/api/banking/customers/:id` | PUT | `apply-customer-changes` |
| 11c | `/api/banking/customers/:id/kyc-status` | PUT | `update-customer-kyc-status` |
| 11d | `/api/banking/customers/:id/risk-profile` | PUT | `update-customer-risk-profile` |
| 12 | `/api/notifications/send` | POST | `send-customer-notification`, `send-document-request`, `send-document-reminder`, `notify-sla-breach`, `escalate-sla-breach` |
| 13 | `/api/compliance/records` | POST | `record-risk-assessment`, `record-screening-outcome`, `record-compliance-decision`, `record-kyc-audit-trail`, `record-investigation-findings`, `record-cancellation`, `record-withdrawal`, `record-adhoc-trigger` |
| 14a | `/api/regulatory/sar/draft` | POST | `prepare-sar-draft` |
| 14b | `/api/regulatory/sar/file` | POST | `file-sar-with-fiu` |
| 15a | `/api/compliance/refresh-cohort` | GET | `fetch-kyc-refresh-cohort` |
| 15b | `/api/compliance/batch-report` | POST | `generate-batch-report` |
| — | `/api/validation/:type` | POST | `validate-transfer-details`, `validate-loan-application`, `validate-detail-changes` |
| — | `/api/compliance/rule-crosscheck` | POST | `rule-based-crosscheck` |
| — | `/api/compliance/assign` | POST | `assign-compliance-reviewer` |
| — | `/api/compliance/sanctions-escalation` | POST | `trigger-sanctions-escalation` |

**Remaining task types that are internal** (no external API needed — handled purely in process variables): `aggregate-screening-results`, `create-template-case-summary`, `set-empty-customer-summary`

## Mock Data Behaviour

- **Sanctions screening**: ~12% chance of a hit
- **PEP screening**: ~8% chance of a hit
- **Adverse media**: ~10% chance of a hit
- **Trade register**: ~25% chance of a turnover discrepancy (for inconsistency detection testing)
- **Identity verification**: ~85% pass rate
- **AI document extraction**: Confidence varies 0.70–1.00 (below 0.85 triggers manual review)
- **AI inconsistency detection**: ~30% chance of finding discrepancies
- **Transaction analysis**: ~15% chance of velocity anomaly, ~10% structuring pattern

All probabilities can be adjusted by editing the `chance()` calls in `server.js`.

## Architecture

```
┌─────────────────┐  ┌──────────────┐  ┌──────────────────┐
│ Customer Portal  │  │  BFF Server  │  │  Camunda 8 SaaS  │
│   :3000          │→ │  :3001       │→ │  (cloud)         │
└─────────────────┘  └──────────────┘  └────────┬─────────┘
                                                │ job workers
                                                ▼
                                       ┌──────────────────┐
                                       │  Mock Services   │
                                       │  :4000           │
                                       │  (this server)   │
                                       └──────────────────┘
```

Job workers running in your BFF (or separately) receive jobs from Camunda, call these mock endpoints, and return the results as process variables.
