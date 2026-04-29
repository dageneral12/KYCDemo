# OP Financial Group — Camunda 8 Customer & Compliance Portal

A production-style demo comprising two web portals, a shared Node.js backend, and a full BPMN/DMN process architecture — all integrated with **Camunda 8 SaaS** via the Orchestration Cluster REST API.

---

## Folder Structure

```
op-camunda-project/
│
├── .env.example                                  # Camunda SaaS credentials template
├── README.md                                     # ← You are here
│
├── frontend/
│   └── src/
│       ├── portals/
│       │   ├── CustomerPortal.jsx                # OP-branded customer banking portal (React)
│       │   └── ComplianceDashboard.jsx           # Internal compliance ops dashboard (React)
│       └── lib/
│           └── api-client.ts                     # Typed frontend API client for the BFF
│
├── backend/
│   ├── package.json                              # Node.js dependencies
│   ├── tsconfig.json                             # TypeScript config
│   ├── README.md                                 # Backend setup & API reference
│   └── src/
│       ├── server.ts                             # BFF server — OAuth2, process start, tasks, queries
│       └── compliance-routes.ts                  # Compliance-specific API routes
│
└── bpmn-architecture/
    ├── ARCHITECTURE.md                           # Full process architecture document (8 sections)
    ├── INTEGRATION-GUIDE.md                      # UI ↔ BPMN/DMN wiring guide
    ├── bpmn/
    │   ├── payment-transfer.bpmn                 # Parent: money transfer journey
    │   ├── loan-application.bpmn                 # Parent: loan/financing application
    │   ├── customer-details-update.bpmn          # Parent: detail change journey
    │   ├── kyc-evaluation.bpmn                   # Child: central KYC orchestration (shared)
    │   ├── risk-assessment.bpmn                  # Child: risk scoring (shared)
    │   ├── sanctions-screening.bpmn              # Child: sanctions/PEP/adverse media (shared)
    │   ├── document-collection.bpmn              # Child: document request & validation (shared)
    │   ├── compliance-review.bpmn                # Child: human compliance review (shared)
    │   ├── periodic-kyc-refresh.bpmn             # Standalone: annual KYC refresh (timer)
    │   └── adhoc-compliance-review.bpmn          # Standalone: ad-hoc review (message)
    └── dmn/
        ├── kyc-applicability.dmn                 # When is KYC required?
        ├── risk-score.dmn                        # Additive risk scoring (COLLECT/SUM)
        ├── risk-level.dmn                        # Score → HIGH/MEDIUM/LOW/NONE
        ├── required-checks.dmn                   # Which checks to run?
        ├── document-requirements.dmn             # Which documents to collect?
        ├── review-routing.dmn                    # Manual review needed? At what level?
        ├── kyc-decision.dmn                      # Final deterministic KYC outcome
        ├── change-sensitivity.dmn                # Detail change sensitivity classification
        └── loan-decision-routing.dmn             # Loan auto-approve / manual / reject
```

---

## Quick Start

### 1. Configure credentials

```bash
cp .env.example backend/.env
# Edit backend/.env with your Camunda Console API client credentials
```

### 2. Start the backend

```bash
cd backend
npm install
npm run build
npm start            # Production: http://localhost:3001
# or
npm run dev          # Development with hot reload
```

### 3. Deploy BPMN & DMN to Camunda

Import all `.bpmn` and `.dmn` files from `bpmn-architecture/` into Camunda Web Modeler and deploy to your cluster.

### 4. Run the frontend portals

Both `.jsx` files are self-contained React components. Use them in Claude.ai artifacts or any React project:

```bash
npm create vite@latest frontend -- --template react
cd frontend && npm install recharts
# Copy portal files into src/ and render as root component
```

### 5. Point UIs to a remote BFF (optional)

Set `window.__BFF_URL__` before the app loads, or for Vite projects set `VITE_BFF_URL`:

```javascript
window.__BFF_URL__ = "https://your-cloud-run-url.run.app";
```

---

## Architecture

```
┌────────────────────────┐   ┌─────────────────────────┐
│   Customer Portal      │   │  Compliance Dashboard   │
│   (React)              │   │  (React + Recharts)     │
└──────────┬─────────────┘   └──────────┬──────────────┘
           └──────────┬─────────────────┘
                      ▼
            ┌───────────────────┐
            │   BFF Server      │
            │   (Express + TS)  │
            └─────────┬─────────┘
                      │  OAuth2 + REST
                      ▼
            ┌───────────────────┐
            │  Camunda 8 SaaS   │
            │  10 BPMN + 9 DMN  │
            └───────────────────┘
```

See `bpmn-architecture/INTEGRATION-GUIDE.md` for detailed UI ↔ BPMN variable mapping and end-to-end flow diagrams.
