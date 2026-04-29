/**
 * OP Financial Group — Backend-for-Frontend (BFF)
 *
 * Connects the OP customer portal frontend to Camunda 8 SaaS.
 *
 * Architecture (per Camunda task application guidance):
 *   Frontend (React)  →  BFF (this server)  →  Camunda 8 SaaS Orchestration Cluster REST API
 *
 * This BFF handles:
 *   1. OAuth2 token acquisition & caching for Camunda SaaS
 *   2. Starting process instances (customer-details-update, loan-application, money-transfer)
 *   3. Querying process instance status & history
 *   4. Querying & completing user tasks
 *   5. Idempotency protection for process starts
 *   6. Retry/backoff for transient 429 backpressure
 *   7. Payload validation & mapping
 */
import "dotenv/config";
interface RetryOptions {
    maxRetries?: number;
    baseDelayMs?: number;
}
/**
 * Make an authenticated request to the Camunda Orchestration Cluster REST API.
 * Handles 429 backpressure with exponential backoff + jitter.
 */
export declare function camundaFetch(path: string, options?: RequestInit, retry?: RetryOptions): Promise<globalThis.Response>;
declare const app: import("express-serve-static-core").Express;
export default app;
//# sourceMappingURL=server.d.ts.map