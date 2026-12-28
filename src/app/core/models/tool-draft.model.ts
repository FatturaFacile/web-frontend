/** The utilities under `/tools`; the id is the route segment and the API path segment. */
export type ToolId =
  | 'vat-calculator'
  | 'margin-calculator'
  | 'commercial-letter'
  | 'vcard-qr'
  | 'qr-generator'
  | 'working-hours'
  | 'camt-statement'
  | 'qr-invoice'
  | 'pdf-editor'
  | 'qr-payment-slip'
  | 'quote'
  | 'mail-merge'
  | 'net-salary'
  | 'employer-cost'
  | 'telework';

/** The tools whose input the API can store as drafts. */
export type DraftToolId = Exclude<ToolId, 'camt-statement' | 'pdf-editor' | 'mail-merge'>;

/** The longest draft title the API accepts. */
export const TOOL_DRAFT_TITLE_MAX_LENGTH = 200;

/** The largest serialized payload the API accepts, in bytes. */
export const TOOL_DRAFT_PAYLOAD_MAX_BYTES = 512 * 1024;

/** A saved draft as the list shows it. */
export interface ToolDraftSummary {
  id: string;
  tool: DraftToolId;
  title: string;
  schema_version: number;
  /** Sent back with every change; the API refuses a stale one with 409. */
  lock_version: number;
  created_at: string | null;
  updated_at: string | null;
}

/** A saved draft with its content. The keys of the payload are stored as written. */
export interface ToolDraft extends ToolDraftSummary {
  payload: Record<string, unknown>;
}

/** What a tool stores: its title and its input, with the version of the input shape. */
export interface ToolDraftInput {
  title: string;
  schema_version: number;
  payload: object;
}

export interface ToolDraftUpdateRequest extends ToolDraftInput {
  lock_version: number;
}

export interface ToolDraftListParams {
  page?: number;
  per_page?: number;
}
