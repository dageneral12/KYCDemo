/**
 * OP Portal — Frontend API Client
 * 
 * Drop this module into your React app to replace the mock CamundaBFF
 * in the portal artifact. It calls the real BFF server endpoints.
 * 
 * Usage:
 *   import { api } from './api-client';
 *   const result = await api.startProcess('loan-application', 'retail', 'FI-100234567', formData);
 */

const BFF_URL = import.meta.env?.VITE_BFF_URL || "http://localhost:3001";

// ── Types ──

export interface ProcessStartResult {
  processInstanceKey: string;
  processDefinitionId: string;
  referenceNumber: string;
  status: string;
  cached?: boolean;
}

export interface ProcessInstance {
  processInstanceKey: string;
  processDefinitionId: string;
  state: "ACTIVE" | "COMPLETED" | "CANCELED" | "INCIDENT";
  startDate: string;
  endDate?: string;
}

export interface SearchResult<T> {
  items: T[];
  total: number;
}

export interface UserTask {
  userTaskKey: string;
  processInstanceKey: string;
  processDefinitionId: string;
  elementId: string;
  assignee?: string;
  state: string;
  creationDate: string;
}

export interface FlowNodeInstance {
  elementInstanceKey: string;
  elementId: string;
  elementType: string;
  state: string;
  startDate: string;
  endDate?: string;
}

// ── HTTP helper ──

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BFF_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Session-Id": getSessionId(),
      "X-Device-Type": getDeviceType(),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: "UNKNOWN", message: res.statusText }));
    throw new ApiError(res.status, body.error, body.message);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

function getSessionId(): string {
  let id = sessionStorage.getItem("op-session-id");
  if (!id) {
    id = `sess_${crypto.randomUUID()}`;
    sessionStorage.setItem("op-session-id", id);
  }
  return id;
}

function getDeviceType(): string {
  return window.innerWidth < 768 ? "mobile" : window.innerWidth < 1024 ? "tablet" : "desktop";
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ── API methods ──

export const api = {
  /**
   * Start a Camunda process instance via the BFF.
   */
  async startProcess(
    processId: "customer-details-update" | "loan-application" | "money-transfer",
    persona: "retail" | "business",
    customerId: string,
    formData: Record<string, unknown>,
    idempotencyKey?: string
  ): Promise<ProcessStartResult> {
    return request<ProcessStartResult>("/api/process/start", {
      method: "POST",
      body: JSON.stringify({ processId, persona, customerId, formData, idempotencyKey }),
    });
  },

  /**
   * Get a process instance by key.
   */
  async getProcessInstance(processInstanceKey: string): Promise<ProcessInstance> {
    return request<ProcessInstance>(`/api/process/${processInstanceKey}`);
  },

  /**
   * Search process instances (for the requests/status panel).
   */
  async searchProcessInstances(params: {
    customerId?: string;
    processDefinitionId?: string;
    state?: string;
    page?: number;
    size?: number;
  }): Promise<SearchResult<ProcessInstance>> {
    return request<SearchResult<ProcessInstance>>("/api/process/search", {
      method: "POST",
      body: JSON.stringify(params),
    });
  },

  /**
   * Search user tasks (for future task inbox integration).
   */
  async searchTasks(params: {
    assignee?: string;
    state?: string;
    processDefinitionId?: string;
    page?: number;
    size?: number;
  }): Promise<SearchResult<UserTask>> {
    return request<SearchResult<UserTask>>("/api/tasks/search", {
      method: "POST",
      body: JSON.stringify(params),
    });
  },

  /**
   * Get a single user task by key.
   */
  async getTask(taskKey: string): Promise<UserTask> {
    return request<UserTask>(`/api/tasks/${taskKey}`);
  },

  /**
   * Complete a user task.
   */
  async completeTask(taskKey: string, variables?: Record<string, unknown>): Promise<void> {
    return request<void>(`/api/tasks/${taskKey}/complete`, {
      method: "POST",
      body: JSON.stringify({ variables }),
    });
  },

  /**
   * Assign/claim a user task.
   */
  async assignTask(taskKey: string, assignee: string): Promise<void> {
    return request<void>(`/api/tasks/${taskKey}/assign`, {
      method: "POST",
      body: JSON.stringify({ assignee }),
    });
  },

  /**
   * Get variables for a process instance.
   */
  async getProcessVariables(processInstanceKey: string): Promise<SearchResult<{ name: string; value: string }>> {
    return request(`/api/process/${processInstanceKey}/variables`);
  },

  /**
   * Get process instance by applicationId (for ComplianceOps dashboard correlation).
   * Used to fetch process metadata after submission for task correlation.
   */
  async getProcessByApplicationId(applicationId: string): Promise<ProcessInstance> {
    return request<ProcessInstance>(`/api/process/by-application/${applicationId}`);
  },

  /**
   * Get all user tasks for a specific process instance.
   * Used in ComplianceOps dashboard to display tasks associated with a process.
   */
  async getTasksByProcess(processInstanceKey: string): Promise<SearchResult<UserTask>> {
    return request<SearchResult<UserTask>>(`/api/tasks/by-process/${processInstanceKey}`);
  },

  /**
   * Get flow node instances for a process (to show process progress).
   */
  async getFlowNodes(processInstanceKey: string): Promise<SearchResult<FlowNodeInstance>> {
    return request(`/api/process/${processInstanceKey}/flow-nodes`);
  },

  /**
   * Health check.
   */
  async health(): Promise<{ status: string; service: string }> {
    return request("/api/health");
  },
};

// ── Polling Manager ──
// Manages automatic polling of process status after submission

interface PollSubscriber {
  onUpdate: (instance: ProcessInstance) => void;
  onError?: (error: ApiError) => void;
  onComplete?: () => void;
}

const activePollIntervals = new Map<string, NodeJS.Timeout>();

/**
 * Start polling a process instance by applicationId.
 * Polls every 10 seconds until process reaches a terminal state (COMPLETED/CANCELED).
 * 
 * @param applicationId - The unique application ID to poll
 * @param subscriber - Callback handlers for updates, errors, and completion
 * @returns Function to stop polling manually
 * 
 * @example
 *   const unsubscribe = api.startPollingProcess(
 *     "a1b2c3d4-e5f6-47e5-80d1-0494253f6269",
 *     {
 *       onUpdate: (instance) => console.log("Status:", instance.state),
 *       onError: (err) => console.error("Poll failed:", err.message),
 *       onComplete: () => console.log("Process completed")
 *     }
 *   );
 *   // Later: unsubscribe();
 */
export function startPollingProcess(
  applicationId: string,
  subscriber: PollSubscriber
): () => void {
  const pollKey = `poll_${applicationId}`;

  // Stop any existing poll for this applicationId
  if (activePollIntervals.has(pollKey)) {
    clearInterval(activePollIntervals.get(pollKey));
  }

  const POLL_INTERVAL_MS = 10 * 1000; // 10 seconds
  let isPolling = true;

  const stopPolling = () => {
    isPolling = false;
    if (activePollIntervals.has(pollKey)) {
      clearInterval(activePollIntervals.get(pollKey)!);
      activePollIntervals.delete(pollKey);
    }
  };

  // Initial immediate poll
  (async () => {
    try {
      const instance = await api.getProcessByApplicationId(applicationId);
      if (!isPolling) return;

      subscriber.onUpdate(instance);

      // Check if process reached terminal state
      if (instance.state === "COMPLETED" || instance.state === "CANCELED") {
        stopPolling();
        subscriber.onComplete?.();
        return;
      }
    } catch (error) {
      if (!isPolling) return;
      const apiError = error instanceof ApiError ? error : new ApiError(0, "POLL_ERROR", String(error));
      subscriber.onError?.(apiError);
    }
  })();

  // Set up recurring poll
  const intervalId = setInterval(async () => {
    if (!isPolling) return;

    try {
      const instance = await api.getProcessByApplicationId(applicationId);
      subscriber.onUpdate(instance);

      // Check if process reached terminal state
      if (instance.state === "COMPLETED" || instance.state === "CANCELED") {
        stopPolling();
        subscriber.onComplete?.();
      }
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError(0, "POLL_ERROR", String(error));
      subscriber.onError?.(apiError);
      // Continue polling even on error
    }
  }, POLL_INTERVAL_MS);

  activePollIntervals.set(pollKey, intervalId);

  // Return stop function for manual cleanup
  return stopPolling;
}
