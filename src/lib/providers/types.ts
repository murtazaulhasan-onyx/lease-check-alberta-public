import type { Usage } from "../types";

export interface ProviderClause {
  id: string;
  ref: string;
  page: number;
  heading?: string;
  text: string;
}

export interface ProviderAuthority {
  id: string;
  citation: string;
  heading: string;
  excerpt: string[];
  plain: string;
}

export interface ProviderRule {
  id: string;
  title: string;
  condition: string;
  triggerFacts: string[];
  authorityIds: string[];
}

export interface ProviderRequest {
  clauses: ProviderClause[];
  /** clause id -> authority ids supplied for that clause (retrieval output). */
  supplied: Record<string, string[]>;
  authorities: ProviderAuthority[];
  rules: ProviderRule[];
  /**
   * True only when the legal context is identical across reviews (full-corpus mode), so a cached
   * prefix can actually be re-read. Per-clause retrieval varies by lease: caching it only adds the
   * 1.25x cache-write charge (measured: 150,679 unread cache-write tokens in the first model run).
   */
  cacheLegalContext?: boolean;
}

export interface ProviderResponse {
  raw: unknown;
  usage: Usage;
  model: string;
}

export interface ReviewProvider {
  /** "scripted" is a test-only provider (never selectable by server configuration). */
  id: "fixture" | "anthropic" | "scripted";
  model: string;
  fixture: boolean;
  /** Prompt version this provider sends (fixture providers send no prompt). */
  promptVersion?: string;
  analyze(req: ProviderRequest, opts: { signal: AbortSignal }): Promise<ProviderResponse>;
}

export class ProviderError extends Error {
  constructor(
    public code: "provider_unavailable" | "provider_timeout" | "provider_error" | "malformed_output" | "input_too_large",
    message: string,
    public retryable = false,
  ) {
    super(message);
  }
}
