/**
 * OP Financial Group — Compliance BFF Routes
 *
 * Add these routes to server.ts to support the Compliance Operations Dashboard.
 * These endpoints query Camunda's Orchestration Cluster REST API (which now
 * unifies what was previously Operate + Tasklist) to pull:
 *   - Flagged process instances
 *   - Process instance history (element instances / flow nodes)
 *   - Variables (risk scores, flag reasons, audit entries)
 *   - User tasks assigned to compliance reviewers
 *   - Incident data
 *
 * Integration approach:
 *   - Process instances are searched via POST /v2/process-instances/search
 *   - Variables (including risk data) via POST /v2/variables/search
 *   - Element instances (audit/history) via POST /v2/element-instances/search
 *   - User tasks via POST /v2/user-tasks/search
 *   - The dashboard aggregates this data into compliance-specific views
 *
 * To use: import and mount these on your Express app, or paste into server.ts
 */
import { Router } from "express";
/** Type matching the camundaFetch function exported from server.ts */
type CamundaFetchFn = (path: string, options?: RequestInit, retry?: {
    maxRetries?: number;
    baseDelayMs?: number;
}) => Promise<globalThis.Response>;
export declare function createComplianceRoutes(camundaFetch: CamundaFetchFn): Router;
export {};
/**
 * INTEGRATION STATUS: ✅ Already wired up
 *
 * server.ts imports and mounts this router via:
 *   import { createComplianceRoutes } from "./compliance-routes.js";
 *   app.use(createComplianceRoutes(camundaFetch));
 *
 * BPMN PROCESS DESIGN NOTES:
 *
 * For the compliance integration to work fully, your BPMN processes should:
 *
 * 1. Include a service task early in the process that runs risk assessment
 *    and sets variables: riskLevel, riskScore, flagReason, recommendedActions
 *
 * 2. Use an exclusive gateway after risk assessment:
 *    - If riskLevel != "NONE" → route to compliance user task
 *    - If riskLevel == "NONE" → continue normal processing
 *
 * 3. The compliance user task should:
 *    - Be a Camunda User Task (not job worker)
 *    - Have candidateGroups: "compliance-team"
 *    - Accept completion variables: complianceDecision, resolutionNotes
 *
 * 4. After the compliance task, an exclusive gateway routes based on decision:
 *    - RESOLVED → continue process
 *    - ESCALATED → escalation sub-process
 *    - REJECTED → rejection end event
 *
 * 5. Optionally include a message intermediate catch event named
 *    "compliance-note" for receiving notes during review.
 *
 * Example BPMN structure:
 *
 *   Start → Risk Assessment (Service Task)
 *         → Gateway: Needs Review?
 *           → Yes → Compliance Review (User Task, candidateGroups: compliance-team)
 *                  → Gateway: Decision?
 *                    → RESOLVED → Continue...
 *                    → ESCALATED → Escalation flow...
 *                    → REJECTED → End (rejected)
 *           → No → Continue normal processing...
 */
//# sourceMappingURL=compliance-routes.d.ts.map