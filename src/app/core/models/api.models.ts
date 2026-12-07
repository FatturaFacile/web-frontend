/** Laravel-style pagination block (matches `PaginationMeta` in the OpenAPI spec). */
export interface LaravelPaginationMeta {
  current_page: number;
  from: number | null;
  last_page: number;
  per_page: number;
  to: number | null;
  total: number;
}

/** Standard FatturaFacile success envelope (`ApiSuccessResponse`). */
export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

/** Generic paginated envelope: `{ success, message, data: T[], meta }`. */
export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: LaravelPaginationMeta;
}

/** Standard error envelope (`ApiErrorResponse`). */
export interface ApiErrorResponse {
  success: false;
  message: string;
  error_code?: string | null;
}

/** HTTP 422 body (RFC 9457 `ValidationProblemDetails` / `ApiValidationErrorResponse`). */
export interface ApiValidationErrorResponse {
  message: string;
  errors: Record<string, string[]>;
  type?: string;
  title?: string;
  detail?: string;
  status?: number;
  code?: string;
}

/** Base query params shared by every list endpoint (`GridRequest` / `GridQuery`). */
export interface QueryFilterParams {
  page?: number;
  per_page?: number;
  search?: string;
  sort_by?: string | null;
  sort_dir?: 'asc' | 'desc' | null;
  filter?: Record<string, readonly string[]>;
  filter_like?: Record<string, string>;
  grid_group_by?: string | null;
  grid_values?: string | null;
  grid_scope?: string | null;
  /** Custom field filters (Mod 010): key => `operator:value`, sent as `cf_filter[key]`. */
  cf_filter?: Record<string, string>;
  /** Custom field sort (Mod 010): a custom field key, `-key` for descending. */
  cf_sort?: string;
}
