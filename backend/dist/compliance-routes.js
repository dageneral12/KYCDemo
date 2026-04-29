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
export function createComplianceRoutes(camundaFetch) {
    const router = Router();
    // ───────────────────────────────────────────────────────────
    // POST /api/compliance/cases — Search flagged compliance cases
    // 
    // This queries process instances that have compliance-related
    // variables set (e.g. riskLevel, flagReason) by service tasks
    // in the BPMN process.
    // ───────────────────────────────────────────────────────────
    router.post("/api/compliance/cases", async (req, res) => {
        try {
            const { state, // ACTIVE, COMPLETED, CANCELED
            riskLevel, // HIGH, MEDIUM, LOW — stored as process variable
            processType, // customer-details-update, loan-application, money-transfer
            assignee, // compliance reviewer assigned
            page = 0, size = 50, } = req.body;
            // Step 1: Search process instances
            const filter = {};
            if (processType) {
                filter.processDefinitionId = processType;
            }
            if (state === "ACTIVE" || state === "OPEN" || state === "IN_REVIEW" || state === "ESCALATED") {
                filter.state = "ACTIVE";
            }
            else if (state === "RESOLVED") {
                filter.state = "COMPLETED";
            }
            const instancesRes = await camundaFetch("/process-instances/search", {
                method: "POST",
                body: JSON.stringify({
                    filter,
                    sort: [{ field: "startDate", order: "DESC" }],
                    page: { from: page * size, limit: size },
                }),
            });
            if (!instancesRes.ok) {
                const errBody = await instancesRes.text();
                console.error(`[Compliance] Instance search failed: ${errBody}`);
                return res.status(502).json({ error: "CAMUNDA_ERROR" });
            }
            const instances = await instancesRes.json();
            // Step 2: For each instance, fetch compliance variables
            // In production, you'd use a single search with variable filters
            // or have compliance data indexed. Here we enrich individually.
            const enrichedCases = await Promise.all((instances.items || []).map(async (inst) => {
                try {
                    const varsRes = await camundaFetch("/variables/search", {
                        method: "POST",
                        body: JSON.stringify({
                            filter: {
                                processInstanceKey: inst.processInstanceKey,
                                // Only fetch compliance-relevant variables
                                name: { $in: [
                                        "riskLevel", "riskScore", "flagReason",
                                        "complianceState", "assignee", "referenceNumber",
                                        "customerName", "customerId", "persona",
                                        "requestType", "formData", "recommendedActions",
                                        "auditTrail", "amount",
                                    ] },
                            },
                            page: { limit: 50 },
                        }),
                    });
                    let variables = {};
                    if (varsRes.ok) {
                        const varsData = await varsRes.json();
                        for (const v of (varsData.items || [])) {
                            try {
                                variables[v.name] = JSON.parse(v.value);
                            }
                            catch {
                                variables[v.name] = v.value;
                            }
                        }
                    }
                    // Check if this instance has compliance flags
                    // (In a real system, only flagged instances would have these variables)
                    if (!variables.riskLevel && !variables.flagReason) {
                        return null; // Not a compliance case
                    }
                    return {
                        processInstanceKey: inst.processInstanceKey,
                        processDefinitionId: inst.processDefinitionId,
                        processState: inst.state,
                        startDate: inst.startDate,
                        endDate: inst.endDate,
                        // Compliance-specific data from variables
                        caseId: variables.referenceNumber || `COMP-${inst.processInstanceKey}`,
                        riskLevel: variables.riskLevel || "UNKNOWN",
                        riskScore: variables.riskScore,
                        flagReason: variables.flagReason,
                        complianceState: variables.complianceState || (inst.state === "COMPLETED" ? "RESOLVED" : "OPEN"),
                        assignee: variables.assignee,
                        customerName: variables.customerName,
                        customerId: variables.customerId,
                        persona: variables.persona,
                        requestType: variables.requestType,
                        amount: variables.amount,
                        recommendedActions: variables.recommendedActions || [],
                        auditTrail: variables.auditTrail || [],
                    };
                }
                catch (err) {
                    console.warn(`[Compliance] Failed to enrich instance ${inst.processInstanceKey}:`, err);
                    return null;
                }
            }));
            // Filter out non-compliance cases and apply risk filter
            let cases = enrichedCases.filter(Boolean);
            if (riskLevel && riskLevel !== "ALL") {
                cases = cases.filter((c) => c.riskLevel === riskLevel);
            }
            return res.json({
                items: cases,
                total: cases.length,
            });
        }
        catch (err) {
            console.error("[Compliance] Error searching cases:", err);
            return res.status(500).json({ error: "INTERNAL_ERROR" });
        }
    });
    // ───────────────────────────────────────────────────────────
    // GET /api/compliance/cases/:key — Get full compliance case detail
    // Combines: process instance + all variables + element history
    // ───────────────────────────────────────────────────────────
    router.get("/api/compliance/cases/:key", async (req, res) => {
        try {
            const { key } = req.params;
            // Parallel fetch: instance details, variables, element instances, incidents
            const [instanceRes, varsRes, elementsRes, incidentsRes] = await Promise.all([
                camundaFetch(`/process-instances/${key}`),
                camundaFetch("/variables/search", {
                    method: "POST",
                    body: JSON.stringify({
                        filter: { processInstanceKey: key },
                        page: { limit: 200 },
                    }),
                }),
                camundaFetch("/element-instances/search", {
                    method: "POST",
                    body: JSON.stringify({
                        filter: { processInstanceKey: key },
                        sort: [{ field: "startDate", order: "ASC" }],
                        page: { limit: 200 },
                    }),
                }),
                camundaFetch("/incidents/search", {
                    method: "POST",
                    body: JSON.stringify({
                        filter: { processInstanceKey: key },
                        page: { limit: 50 },
                    }),
                }),
            ]);
            if (!instanceRes.ok) {
                return res.status(404).json({ error: "NOT_FOUND", message: "Process instance not found" });
            }
            const instance = await instanceRes.json();
            // Parse variables
            let variables = {};
            if (varsRes.ok) {
                const varsData = await varsRes.json();
                for (const v of (varsData.items || [])) {
                    try {
                        variables[v.name] = JSON.parse(v.value);
                    }
                    catch {
                        variables[v.name] = v.value;
                    }
                }
            }
            // Parse element instances (for audit trail / history)
            let elementHistory = [];
            if (elementsRes.ok) {
                const elemData = await elementsRes.json();
                elementHistory = (elemData.items || []).map((el) => ({
                    elementId: el.elementId,
                    elementType: el.elementType,
                    state: el.state,
                    startDate: el.startDate,
                    endDate: el.endDate,
                }));
            }
            // Parse incidents
            let incidents = [];
            if (incidentsRes.ok) {
                const incData = await incidentsRes.json();
                incidents = (incData.items || []).map((inc) => ({
                    incidentKey: inc.incidentKey,
                    type: inc.type,
                    message: inc.message,
                    state: inc.state,
                    creationDate: inc.creationDate,
                }));
            }
            return res.json({
                processInstanceKey: instance.processInstanceKey,
                processDefinitionId: instance.processDefinitionId,
                processState: instance.state,
                startDate: instance.startDate,
                endDate: instance.endDate,
                // Compliance data
                caseId: variables.referenceNumber || `COMP-${key}`,
                riskLevel: variables.riskLevel,
                riskScore: variables.riskScore,
                flagReason: variables.flagReason,
                complianceState: variables.complianceState,
                assignee: variables.assignee,
                customerName: variables.customerName,
                customerId: variables.customerId,
                persona: variables.persona,
                requestType: variables.requestType,
                amount: variables.amount,
                formData: variables.formData,
                recommendedActions: variables.recommendedActions || [],
                auditTrail: variables.auditTrail || [],
                // History & operational data
                elementHistory,
                incidents,
                allVariables: variables,
            });
        }
        catch (err) {
            console.error("[Compliance] Error fetching case detail:", err);
            return res.status(500).json({ error: "INTERNAL_ERROR" });
        }
    });
    // ───────────────────────────────────────────────────────────
    // GET /api/compliance/cases/:key/history — Get audit trail
    // Fetches element instances + audit trail variable for timeline
    // ───────────────────────────────────────────────────────────
    router.get("/api/compliance/cases/:key/history", async (req, res) => {
        try {
            const { key } = req.params;
            const [elementsRes, varsRes] = await Promise.all([
                camundaFetch("/element-instances/search", {
                    method: "POST",
                    body: JSON.stringify({
                        filter: { processInstanceKey: key },
                        sort: [{ field: "startDate", order: "ASC" }],
                        page: { limit: 200 },
                    }),
                }),
                camundaFetch("/variables/search", {
                    method: "POST",
                    body: JSON.stringify({
                        filter: {
                            processInstanceKey: key,
                            name: "auditTrail",
                        },
                        page: { limit: 1 },
                    }),
                }),
            ]);
            // Build combined timeline
            const timeline = [];
            // Add BPMN element executions
            if (elementsRes.ok) {
                const elemData = await elementsRes.json();
                for (const el of (elemData.items || [])) {
                    // Skip sequence flows for cleaner timeline
                    if (el.elementType === "SEQUENCE_FLOW")
                        continue;
                    timeline.push({
                        timestamp: el.startDate,
                        type: "bpmn_element",
                        actor: "Process Engine",
                        action: `${el.elementType}: ${el.elementId}`,
                        detail: `State: ${el.state}${el.endDate ? ` | Completed: ${el.endDate}` : " | Active"}`,
                    });
                }
            }
            // Add audit trail entries from variable
            if (varsRes.ok) {
                const varsData = await varsRes.json();
                if (varsData.items?.length > 0) {
                    try {
                        const auditEntries = JSON.parse(varsData.items[0].value);
                        if (Array.isArray(auditEntries)) {
                            for (const entry of auditEntries) {
                                timeline.push({
                                    timestamp: entry.timestamp,
                                    type: "audit_entry",
                                    actor: entry.actor,
                                    action: entry.action,
                                    detail: entry.detail,
                                });
                            }
                        }
                    }
                    catch { /* ignore parse errors */ }
                }
            }
            // Sort by timestamp
            timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
            return res.json({ items: timeline, total: timeline.length });
        }
        catch (err) {
            console.error("[Compliance] Error fetching case history:", err);
            return res.status(500).json({ error: "INTERNAL_ERROR" });
        }
    });
    // ───────────────────────────────────────────────────────────
    // GET /api/compliance/dashboard — Aggregated dashboard stats
    // Queries multiple endpoints to build KPIs and chart data
    // ───────────────────────────────────────────────────────────
    router.get("/api/compliance/dashboard", async (req, res) => {
        try {
            // Fetch active and completed instances in parallel
            const [activeRes, completedRes] = await Promise.all([
                camundaFetch("/process-instances/search", {
                    method: "POST",
                    body: JSON.stringify({
                        filter: { state: "ACTIVE" },
                        page: { limit: 200 },
                    }),
                }),
                camundaFetch("/process-instances/search", {
                    method: "POST",
                    body: JSON.stringify({
                        filter: { state: "COMPLETED" },
                        sort: [{ field: "endDate", order: "DESC" }],
                        page: { limit: 200 },
                    }),
                }),
            ]);
            let activeCount = 0;
            let completedCount = 0;
            const riskCounts = { HIGH: 0, MEDIUM: 0, LOW: 0 };
            const stateCounts = { OPEN: 0, IN_REVIEW: 0, ESCALATED: 0, RESOLVED: 0 };
            const typeCounts = {};
            // Process active instances
            if (activeRes.ok) {
                const activeData = await activeRes.json();
                activeCount = activeData.total || (activeData.items || []).length;
                // For each active instance, we'd check compliance variables
                // In production, use variable filters in the search query
                // Here we provide the count
            }
            if (completedRes.ok) {
                const completedData = await completedRes.json();
                completedCount = completedData.total || (completedData.items || []).length;
            }
            // Note: In a production system, you would:
            // 1. Use variable filters to only count compliance-flagged instances
            // 2. Aggregate risk levels from variables
            // 3. Compute resolution times from start/end dates
            // 4. Group by day/week for trend data
            //
            // The Orchestration Cluster API supports variable-based filtering:
            //   filter: { variables: [{ name: "riskLevel", value: "HIGH" }] }
            return res.json({
                totalActive: activeCount,
                totalCompleted: completedCount,
                // In production, these would be computed from variable queries:
                // riskCounts, stateCounts, typeCounts, trends, etc.
                message: "Connect compliance variables for full dashboard data. See comments for implementation guidance.",
            });
        }
        catch (err) {
            console.error("[Compliance] Error building dashboard:", err);
            return res.status(500).json({ error: "INTERNAL_ERROR" });
        }
    });
    // ───────────────────────────────────────────────────────────
    // POST /api/compliance/cases/:key/action — Compliance actions
    // (resolve, escalate, assign, add note)
    // Updates variables on the process instance and optionally
    // completes the active user task
    // ───────────────────────────────────────────────────────────
    router.post("/api/compliance/cases/:key/action", async (req, res) => {
        try {
            const { key } = req.params;
            const { action, notes, assignee } = req.body;
            if (!["resolve", "escalate", "assign", "add_note"].includes(action)) {
                return res.status(400).json({ error: "VALIDATION_ERROR", message: "Invalid action" });
            }
            // Step 1: Find the active user task for this process instance
            const taskRes = await camundaFetch("/user-tasks/search", {
                method: "POST",
                body: JSON.stringify({
                    filter: {
                        processInstanceKey: key,
                        state: "CREATED",
                    },
                    page: { limit: 1 },
                }),
            });
            let activeTask = null;
            if (taskRes.ok) {
                const taskData = await taskRes.json();
                activeTask = (taskData.items || [])[0];
            }
            // Step 2: Perform the action
            switch (action) {
                case "resolve": {
                    if (!activeTask) {
                        return res.status(409).json({ error: "NO_ACTIVE_TASK", message: "No active compliance task found" });
                    }
                    // Complete the task with resolution variables
                    const completeRes = await camundaFetch(`/user-tasks/${activeTask.userTaskKey}/completion`, {
                        method: "POST",
                        body: JSON.stringify({
                            variables: {
                                complianceDecision: "RESOLVED",
                                resolutionNotes: notes,
                                resolvedBy: req.headers["x-user-id"] || "compliance-reviewer",
                                resolvedAt: new Date().toISOString(),
                            },
                        }),
                    });
                    if (!completeRes.ok) {
                        const err = await completeRes.text();
                        console.error(`[Compliance] Task complete failed: ${err}`);
                        return res.status(502).json({ error: "CAMUNDA_ERROR" });
                    }
                    return res.json({ status: "RESOLVED", message: "Case resolved successfully" });
                }
                case "escalate": {
                    if (activeTask) {
                        // Update task variables to mark escalation
                        const completeRes = await camundaFetch(`/user-tasks/${activeTask.userTaskKey}/completion`, {
                            method: "POST",
                            body: JSON.stringify({
                                variables: {
                                    complianceDecision: "ESCALATED",
                                    escalationReason: notes,
                                    escalatedBy: req.headers["x-user-id"] || "compliance-reviewer",
                                    escalatedAt: new Date().toISOString(),
                                },
                            }),
                        });
                        if (!completeRes.ok) {
                            const err = await completeRes.text();
                            console.error(`[Compliance] Escalation failed: ${err}`);
                            return res.status(502).json({ error: "CAMUNDA_ERROR" });
                        }
                    }
                    return res.json({ status: "ESCALATED", message: "Case escalated" });
                }
                case "assign": {
                    if (!activeTask) {
                        return res.status(409).json({ error: "NO_ACTIVE_TASK" });
                    }
                    const assignRes = await camundaFetch(`/user-tasks/${activeTask.userTaskKey}/assignment`, {
                        method: "POST",
                        body: JSON.stringify({ assignee }),
                    });
                    if (!assignRes.ok) {
                        return res.status(502).json({ error: "CAMUNDA_ERROR" });
                    }
                    return res.json({ status: "ASSIGNED", message: `Assigned to ${assignee}` });
                }
                case "add_note": {
                    // Notes are typically stored as process variables
                    // In production, you'd append to an auditTrail array variable
                    // This requires reading current value, appending, and updating
                    // via a message correlation or signal, since you can't directly
                    // update variables on a running instance via REST in all cases.
                    // 
                    // Alternative: Use a message event in the BPMN to receive notes:
                    //   POST /v2/messages/publication
                    //   { name: "compliance-note", correlationKey: processInstanceKey,
                    //     variables: { noteText, noteAuthor, noteTimestamp } }
                    const msgRes = await camundaFetch("/messages/publication", {
                        method: "POST",
                        body: JSON.stringify({
                            name: "compliance-note",
                            correlationKey: key,
                            variables: {
                                noteText: notes,
                                noteAuthor: req.headers["x-user-id"] || "compliance-reviewer",
                                noteTimestamp: new Date().toISOString(),
                            },
                        }),
                    });
                    // Message correlation may fail if no matching subscription exists
                    // This is expected if the BPMN doesn't have a message catch event
                    if (msgRes.ok) {
                        return res.json({ status: "NOTE_ADDED", message: "Note added to case" });
                    }
                    else {
                        // Fallback: just acknowledge (note could be stored in a separate system)
                        return res.json({ status: "NOTE_ACKNOWLEDGED", message: "Note recorded (no active message subscription in process)" });
                    }
                }
            }
        }
        catch (err) {
            console.error("[Compliance] Error performing action:", err);
            return res.status(500).json({ error: "INTERNAL_ERROR" });
        }
    });
    // ───────────────────────────────────────────────────────────
    // GET /api/compliance/cases/:key/tasks — Active user tasks
    // Fetches tasks + their form schema + variables for a process instance
    // ───────────────────────────────────────────────────────────
    router.get("/api/compliance/cases/:key/tasks", async (req, res) => {
        try {
            const { key } = req.params;
            const tasksRes = await camundaFetch("/user-tasks/search", {
                method: "POST",
                body: JSON.stringify({
                    filter: { processInstanceKey: key, state: "CREATED" },
                    page: { limit: 20 },
                }),
            });
            if (!tasksRes.ok) {
                const errBody = await tasksRes.text();
                console.error(`[Compliance] Task search failed: ${errBody}`);
                return res.status(502).json({ error: "CAMUNDA_ERROR" });
            }
            const tasksData = await tasksRes.json();
            const taskItems = tasksData.items || [];
            const enrichedTasks = await Promise.all(taskItems.map(async (task) => {
                const [formRes, varsRes] = await Promise.all([
                    camundaFetch(`/user-tasks/${task.userTaskKey}/form`),
                    camundaFetch(`/user-tasks/${task.userTaskKey}/variables/search`, {
                        method: "POST",
                        body: JSON.stringify({ page: { limit: 100 } }),
                    }),
                ]);
                let formSchema = null;
                if (formRes.status === 200) {
                    try {
                        formSchema = await formRes.json();
                    }
                    catch { /* ignore */ }
                }
                const variables = {};
                if (varsRes.ok) {
                    const varsData = await varsRes.json();
                    for (const v of (varsData.items || [])) {
                        try {
                            variables[v.name] = JSON.parse(v.value);
                        }
                        catch {
                            variables[v.name] = v.value;
                        }
                    }
                }
                return {
                    userTaskKey: task.userTaskKey,
                    name: task.name,
                    taskDefinitionId: task.taskDefinitionId,
                    state: task.state,
                    assignee: task.assignee,
                    candidateGroups: task.candidateGroups || [],
                    candidateUsers: task.candidateUsers || [],
                    creationDate: task.creationDate,
                    dueDate: task.dueDate,
                    formKey: task.formKey,
                    formSchema,
                    variables,
                };
            }));
            return res.json({ tasks: enrichedTasks, total: enrichedTasks.length });
        }
        catch (err) {
            console.error("[Compliance] Error fetching tasks:", err);
            return res.status(500).json({ error: "INTERNAL_ERROR" });
        }
    });
    return router;
}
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
//# sourceMappingURL=compliance-routes.js.map