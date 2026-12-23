import type { CreateProjectRequest } from './project-request-contract.ts';

export const PROJECT_REQUEST_LOCAL_STATE_VALUES = [
  'received',
  'taken_in_charge_simulated',
] as const;

export type ProjectRequestLocalState = (typeof PROJECT_REQUEST_LOCAL_STATE_VALUES)[number];

export interface ProjectRequestLocalRecord {
  readonly requestId: string;
  readonly state: ProjectRequestLocalState;
}

export type ProjectRequestRepositoryResult =
  | {
      readonly disposition: 'created' | 'existing';
      readonly record: ProjectRequestLocalRecord;
    }
  | { readonly disposition: 'conflict' };

interface StoredProjectRequest {
  readonly requestId: string;
  readonly canonicalRequest: string;
  state: ProjectRequestLocalState;
}

/** Process-local request storage for the offline demonstration only. */
export class ProjectRequestInMemoryRepository {
  readonly #byIdempotencyKey = new Map<string, StoredProjectRequest>();
  readonly #byRequestId = new Map<string, StoredProjectRequest>();
  #nextSequence = 1;

  createOrReturn(
    request: CreateProjectRequest,
    canonicalRequest: string,
  ): ProjectRequestRepositoryResult {
    const existing = this.#byIdempotencyKey.get(request.idempotencyKey);
    if (existing !== undefined) {
      if (existing.canonicalRequest !== canonicalRequest) return { disposition: 'conflict' };
      return { disposition: 'existing', record: this.#publicRecord(existing) };
    }

    const requestId = `local_request_${this.#nextSequence.toString().padStart(6, '0')}`;
    this.#nextSequence += 1;
    const stored: StoredProjectRequest = { requestId, canonicalRequest, state: 'received' };
    this.#byIdempotencyKey.set(request.idempotencyKey, stored);
    this.#byRequestId.set(requestId, stored);
    return { disposition: 'created', record: this.#publicRecord(stored) };
  }

  takeInChargeSimulated(requestId: string): ProjectRequestLocalRecord | null {
    const stored = this.#byRequestId.get(requestId);
    if (stored === undefined) return null;
    if (stored.state === 'received') stored.state = 'taken_in_charge_simulated';
    return this.#publicRecord(stored);
  }

  #publicRecord(stored: StoredProjectRequest): ProjectRequestLocalRecord {
    return { requestId: stored.requestId, state: stored.state };
  }
}
