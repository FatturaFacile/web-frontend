/** Background tasks, server side datasets and plan limits of the platform scalability API (Mod 264). */

export type BackgroundTaskStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export const ACTIVE_TASK_STATUSES: readonly BackgroundTaskStatus[] = ['pending', 'processing'];

export interface BackgroundTaskSummary {
  rows?: number;
  processed?: number;
  imported?: number;
  rejected?: number;
  resource?: string;
  format?: string;
}

export interface BackgroundTask {
  id: string;
  type: string;
  queue: string;
  status: BackgroundTaskStatus;
  is_final: boolean;
  title: string | null;
  progress: number;
  total_rows: number | null;
  processed_rows: number;
  failed_rows: number;
  attempts: number;
  summary: BackgroundTaskSummary | null;
  error_code: string | null;
  error_message: string | null;
  has_artifact: boolean;
  artifact_name: string | null;
  has_error_report: boolean;
  cancel_requested: boolean;
  started_at: string | null;
  finished_at: string | null;
  expires_at: string | null;
  created_at: string | null;
}

export interface BackgroundTaskListMeta {
  next_cursor: string | null;
  has_more: boolean;
  active_count: number;
  concurrent_heavy_jobs: number;
}

export interface BackgroundTaskList {
  items: BackgroundTask[];
  meta: BackgroundTaskListMeta;
}

export type ExportFormat = 'csv' | 'json' | 'ndjson' | 'xml';

export const EXPORT_FORMATS: readonly ExportFormat[] = ['csv', 'json', 'ndjson', 'xml'];

export interface PlatformDataSource {
  key: string;
  columns: string[];
  sortable: string[];
  filterable: string[];
  searchable: string[];
}

export interface PlatformDataSources {
  sources: PlatformDataSource[];
  formats: ExportFormat[];
}

export type PlatformRow = Record<string, string | number | boolean | null>;

export interface PlatformDataQuery {
  page?: number;
  per_page?: number;
  pagination?: 'offset' | 'cursor';
  cursor?: string | null;
  total?: boolean;
  sort?: string | null;
  direction?: 'asc' | 'desc';
  search?: string;
  filter?: Record<string, string>;
  from?: string;
  to?: string;
}

export interface PlatformDataPage {
  items: PlatformRow[];
  meta: {
    pagination: 'offset' | 'cursor' | 'simple';
    per_page: number;
    current_page?: number;
    last_page?: number;
    total?: number;
    next_cursor?: string | null;
    has_more: boolean;
  };
}

export interface PlatformExportRequest {
  resource: string;
  format: ExportFormat;
  search?: string;
  filter?: Record<string, string>;
  from?: string;
  to?: string;
}

export interface PlatformLimits {
  limits: {
    plan_code: string;
    api_requests_per_minute: number;
    api_requests_per_user_per_minute: number;
    concurrent_heavy_jobs: number;
    max_batch_rows: number;
    max_payload_kb: number;
    max_export_rows: number;
  };
  usage: { running_tasks: number; queued_tasks: number; api_requests_remaining: number };
}
