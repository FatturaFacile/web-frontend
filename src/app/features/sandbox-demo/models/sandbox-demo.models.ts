import type { LoginResult } from '@core/api/auth-api.service';

/** Locales the demo catalog is served in (`locale` query string of the API). */
export type DemoLocale = 'it' | 'en' | 'de' | 'fr';

/** Lifecycle of a sandbox tenant as the API reports it. */
export type SandboxStatusCode = 'provisioning' | 'ready' | 'expired_purged' | 'failed';

/** Localized texts of the demo screens, keyed `group.name`; every one of them comes from the API. */
export type DemoTexts = Readonly<Record<string, string>>;

/** A demo role the visitor can try (`CEO`, `CFO` ...); label and description are localized by the API. */
export interface DemoPersona {
  readonly code: string;
  readonly role: string;
  readonly icon: string;
  readonly label: string;
  readonly description: string;
}

export interface DemoCompanySummary {
  readonly name: string;
  readonly city: string;
}

/** A demo that can be launched (`ch-ticino-precision`, `it-meccanica-lombarda`, `holding-ch-it`). */
export interface DemoBlueprint {
  readonly code: string;
  readonly environment_type: string;
  readonly badge_code: string;
  readonly country_code: string;
  readonly default_locale: string;
  readonly title: string;
  readonly description: string;
  readonly company: DemoCompanySummary;
  readonly personas: readonly DemoPersona[];
}

/** `GET /demo/catalog` (public). */
export interface DemoCatalog {
  readonly locale: string;
  readonly ttl_hours: number;
  readonly blueprints: readonly DemoBlueprint[];
  readonly texts: DemoTexts;
}

export interface SandboxLinkedTenant {
  readonly tenant_id: string;
  readonly name: string;
  readonly country: string;
}

export interface SandboxSinkholeSummary {
  readonly active: boolean;
  readonly intercepted_count: number;
  readonly last_intercepted_at: string | null;
}

/** The status payload shared by every sandbox endpoint. */
export interface SandboxStatus {
  readonly id: string;
  readonly is_sandbox: true;
  readonly status: SandboxStatusCode;
  readonly progress_percent: number;
  readonly progress_step: string | null;
  readonly progress_label: string | null;
  readonly failure_reason: string | null;
  readonly environment_type: string;
  readonly badge_code: string;
  readonly badge_label: string;
  readonly banner_message: string;
  readonly seed_profile_code: string | null;
  readonly mask_pii_on_clone: boolean;
  readonly created_at: string;
  readonly expires_at: string | null;
  readonly seconds_remaining: number | null;
  readonly can_reset: boolean;
  readonly provisioning_duration_ms: number | null;
  readonly sandbox_tenant_id: string;
  readonly linked_tenants: readonly SandboxLinkedTenant[];
  readonly sinkhole: SandboxSinkholeSummary;
  readonly active_persona: string | null;
  readonly personas: readonly DemoPersona[];
  readonly texts: DemoTexts;
  readonly locale: string;
}

/** `GET /sandbox/current` answer for a tenant that is not a sandbox. */
export interface NotSandbox {
  readonly is_sandbox: false;
}

export type CurrentSandboxAnswer = SandboxStatus | NotSandbox;

/** `POST /demo/environments`: the status plus the access token (shown once). */
export interface DemoEnvironmentCreated extends SandboxStatus {
  readonly access_token: string;
}

/** `POST /demo/environments/{id}/session` and `POST /sandbox/current/persona`: the login answer plus the sandbox status. */
export interface SandboxSessionResult extends LoginResult {
  readonly sandbox?: SandboxStatus;
}

export interface SinkholeLogEntry {
  readonly id: string;
  readonly channel: string;
  readonly destination: string | null;
  readonly subject: string | null;
  readonly payload: unknown;
  readonly occurred_at: string;
}

export interface SinkholePageMeta {
  readonly current_page: number;
  readonly last_page: number;
  readonly per_page: number;
  readonly total: number;
}

export interface SinkholePage {
  readonly data: readonly SinkholeLogEntry[];
  readonly meta: SinkholePageMeta;
}

export interface SinkholeQuery {
  readonly channel?: string | null;
  readonly page?: number;
  readonly perPage?: number;
}

export interface CloneSandboxRequest {
  readonly mask_pii_on_clone: boolean;
  readonly ttl_hours: number;
}

export const EMPTY_SINKHOLE_META: SinkholePageMeta = {
  current_page: 1,
  last_page: 1,
  per_page: 25,
  total: 0,
};

/** Header carrying the plain access token of a demo environment. */
export const DEMO_ACCESS_TOKEN_HEADER = 'X-Demo-Access-Token';

export function isSandboxStatus(answer: CurrentSandboxAnswer | null | undefined): answer is SandboxStatus {
  return answer?.is_sandbox === true;
}
