# OP Financial Group — Customer Portal BFF

Backend-for-Frontend server connecting the OP customer portal to **Camunda 8 SaaS**.

## Architecture

```
┌─────────────────┐       ┌──────────────┐       ┌──────────────────────────┐
│  React Portal   │──────▶│   BFF        │──────▶│  Camunda 8 SaaS          │
│  (op-portal.jsx)│ REST  │  (server.ts) │ REST  │  Orchestration Cluster   │
│  localhost:3000  │       │ localhost:3001│       │  REST API v2             │
└─────────────────┘       └──────────────┘       └──────────────────────────┘
                                │                         │
                                │ OAuth2 client_credentials│
                                │─────────────────────────▶│
                                │                  login.cloud.camunda.io
```

This follows the [Camunda task application architecture](https://docs.camunda.io/docs/apis-tools/frontend-development/task-applications/task-application-architecture/) — a custom frontend with a BFF layer that calls Camunda APIs.

## Features

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | GET | Health check |
| `/api/process/start` | POST | Start a process instance |
| `/api/process/:key` | GET | Get process instance details |
| `/api/process/search` | POST | Search/query process instances |
| `/api/process/:key/variables` | GET | Get process variables |
| `/api/process/:key/flow-nodes` | GET | Get flow node instances |
| `/api/process/:key/incidents` | GET | Get process incidents |
| `/api/tasks/search` | POST | Search user tasks |
| `/api/tasks/:key` | GET | Get a user task |
| `/api/tasks/:key/complete` | POST | Complete a user task |
| `/api/tasks/:key/assign` | POST | Assign a user task |

## Prerequisites

1. **Node.js ≥ 20**
2. **Camunda 8 SaaS account** — [Sign up free](https://accounts.camunda.io/signup)
3. **A running cluster** with at least one of the three BPMN processes deployed

## Camunda Setup

### 1. Create API Client

In [Camunda Console](https://console.cloud.camunda.io):

1. Go to **Organization → API Clients**
2. Click **Create new client**
3. Grant scopes: **Zeebe**, **Operate**, **Tasklist**
4. Copy the `Client ID`, `Client Secret`, and cluster connection details

### 2. Deploy BPMN Processes

Deploy these three BPMN process definitions to your cluster:

- `customer-details-update` — Triggered when a customer updates their contact details
- `loan-application` — Triggered when a customer applies for a loan/financing
- `money-transfer` — Triggered when a customer initiates a transfer

You can deploy via [Web Modeler](https://modeler.cloud.camunda.io) or the API. Minimal process examples:

```xml
<!-- customer-details-update.bpmn (minimal example) -->
<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
  id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="customer-details-update" name="Customer Details Update" isExecutable="true">
    <bpmn:startEvent id="start" name="Details submitted" />
    <bpmn:userTask id="review" name="Review changes" />
    <bpmn:serviceTask id="apply" name="Apply to core banking" />
    <bpmn:endEvent id="end" name="Update complete" />
    <bpmn:sequenceFlow sourceRef="start" targetRef="review" />
    <bpmn:sequenceFlow sourceRef="review" targetRef="apply" />
    <bpmn:sequenceFlow sourceRef="apply" targetRef="end" />
  </bpmn:process>
</bpmn:definitions>
```

### 3. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your Camunda credentials:

```env
CAMUNDA_BASE_URL=https://bru-2.zeebe.camunda.io/<your-cluster-id>/v2
CAMUNDA_OAUTH_URL=https://login.cloud.camunda.io/oauth/token
CAMUNDA_CLIENT_ID=<your-client-id>
CAMUNDA_CLIENT_SECRET=<your-client-secret>
CAMUNDA_TOKEN_AUDIENCE=zeebe.camunda.io
FRONTEND_URLS=http://localhost:3000,http://localhost:5173
# Optional backwards-compatible single origin setting:
# FRONTEND_URL=http://localhost:3000
```

## Running

```bash
# Install dependencies
npm install

# Development (with hot reload)
npm run dev

# Production build
npm run build
npm start
```

The server starts on `http://localhost:3001`.

## Connecting the Frontend

### Option A: Update the existing portal artifact

Replace the mock `CamundaBFF` object in `op-portal.jsx` with real fetch calls:

```javascript
// Replace the simulated CamundaBFF.startProcess with:
const CamundaBFF = {
  async startProcess(processId, variables) {
    const res = await fetch("http://localhost:3001/api/process/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        processId,
        persona: variables.persona,
        customerId: variables.customerId,
        formData: variables.formData,
      }),
    });
    if (!res.ok) throw new Error("Process start failed");
    return res.json();
  },
};
```

### Option B: Use the typed API client

Copy `api-client.ts` into your React project and use it:

```typescript
import { api } from './api-client';

// Start a process
const result = await api.startProcess(
  'loan-application',
  'retail',
  'FI-100234567',
  { amount: '15000', term: '36', purpose: 'home-improvement' }
);
console.log(result.referenceNumber); // "REQ-2026-XXXX"

// Search process instances for status panel
const instances = await api.searchProcessInstances({
  customerId: 'FI-100234567',
});

// Search user tasks
const tasks = await api.searchTasks({
  assignee: 'elina.virtanen',
});
```

## Process Start Payload

When the BFF calls `POST /v2/process-instances`, it sends:

```json
{
  "processDefinitionId": "loan-application",
  "variables": {
    "persona": "retail",
    "customerId": "FI-100234567",
    "sessionId": "sess_abc123...",
    "submittedAt": "2026-04-15T10:30:00.000Z",
    "channel": "web-portal",
    "requestType": "loan-application",
    "referenceNumber": "REQ-2026-0412",
    "formData": {
      "amount": "15000",
      "term": "36",
      "purpose": "home-improvement",
      "employment": "employed",
      "monthlyIncome": "4200"
    },
    "uiContext": {
      "locale": "fi-FI",
      "deviceType": "desktop",
      "sourcePage": "/loan-application"
    }
  },
  "awaitCompletion": false
}
```

## Built-in Protections

- **OAuth2 token caching** — Tokens are cached in memory and refreshed 60s before expiry
- **429 backpressure handling** — Exponential backoff with jitter on rate-limit responses
- **401 auto-refresh** — Token cache is cleared and retried on authentication failures
- **Idempotency** — Duplicate process starts within 24h return cached results
- **Payload validation** — All incoming requests are validated before forwarding to Camunda

## Alternative: Using the Camunda 8 JS SDK

Instead of raw HTTP calls, you can use the official [`@camunda8/sdk`](https://www.npmjs.com/package/@camunda8/sdk) package:

```bash
npm install @camunda8/sdk
```

```typescript
import { Camunda8 } from '@camunda8/sdk';

// Configure via environment variables:
// ZEEBE_REST_ADDRESS, ZEEBE_CLIENT_ID, ZEEBE_CLIENT_SECRET, CAMUNDA_OAUTH_URL

const c8 = new Camunda8();
const client = c8.getOrchestrationClusterApiClient();

// Start process
const result = await client.createProcessInstance({
  processDefinitionId: 'loan-application',
  variables: { /* ... */ },
});

// Search tasks
const tasks = await client.searchUserTasks({
  filter: { assignee: 'elina.virtanen' },
});
```

The SDK handles OAuth token lifecycle automatically.

## License

Internal demo — OP Financial Group branding used for demonstration purposes only.
