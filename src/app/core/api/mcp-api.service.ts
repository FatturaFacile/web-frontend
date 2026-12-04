import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import { ApiResponse, PaginatedResponse } from '../models';

export type McpClientType = 'claude_desktop' | 'claude_code' | 'cursor' | 'custom';
export type McpScope = 'read' | 'write';
export type McpConnectionStatus = 'active' | 'revoked' | 'expired';
export type McpCallStatus = 'ok' | 'error' | 'denied';

/** An AI client allowed to call the MCP endpoint of the company. The token itself is never part of it. */
export interface McpConnection {
  id: string;
  name: string;
  client_type: McpClientType;
  token_prefix: string;
  scopes: McpScope[];
  allowed_tools: string[];
  client_info: Record<string, unknown> | null;
  protocol_version: string | null;
  status: McpConnectionStatus;
  expires_at: string | null;
  last_connected_at: string | null;
  revoked_at: string | null;
  created_at: string | null;
}

/** Ready-to-paste configuration of one client. */
export interface McpSnippet {
  label: string;
  language: 'json' | 'shell';
  file: string | null;
  content: string;
}

/** The answer to creating or rotating a connection: the only time the token and the snippets are returned. */
export interface McpIssuedConnection extends McpConnection {
  token: string;
  snippets: Record<McpClientType, McpSnippet>;
}

export interface McpTool {
  name: string;
  title: string;
  description: string;
  is_write: boolean;
  input_schema: Record<string, unknown>;
}

export interface McpResourceInfo {
  uri: string;
  name: string;
  description: string;
}

export interface McpCatalog {
  endpoint: string;
  protocol_version: string;
  client_types: McpClientType[];
  tools: McpTool[];
  resources: McpResourceInfo[];
}

export interface McpToolCall {
  id: string;
  connection_id: string;
  connection_name: string | null;
  rpc_method: string;
  tool_name: string | null;
  arguments: Record<string, unknown> | null;
  status: McpCallStatus;
  error_code: number | null;
  error_message: string | null;
  duration_ms: number;
  created_at: string | null;
}

export interface McpConnectionRequest {
  name?: string;
  client_type?: McpClientType;
  scopes?: McpScope[];
  allowed_tools?: string[];
  expires_at?: string | null;
}

export interface McpToolCallFilters {
  connection_id?: string;
  status?: McpCallStatus;
  tool_name?: string;
  page?: number;
  per_page?: number;
}

/** MCP server management: connections of AI clients, tool and resource catalogue, call audit log (`/mcp/*`). */
@Service()
export class McpApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/mcp`;

  getCatalog(): Observable<ApiResponse<McpCatalog>> {
    return this.http.get<ApiResponse<McpCatalog>>(`${this.base}/catalog`);
  }

  listConnections(): Observable<PaginatedResponse<McpConnection>> {
    return this.http.get<PaginatedResponse<McpConnection>>(`${this.base}/connections`, {
      params: toHttpParams({ per_page: 100 }),
    });
  }

  /** The token and the snippets are returned only in this response. */
  createConnection(payload: McpConnectionRequest): Observable<ApiResponse<McpIssuedConnection>> {
    return this.http.post<ApiResponse<McpIssuedConnection>>(`${this.base}/connections`, payload);
  }

  updateConnection(id: string, payload: McpConnectionRequest): Observable<ApiResponse<McpConnection>> {
    return this.http.put<ApiResponse<McpConnection>>(`${this.base}/connections/${id}`, payload);
  }

  /** Replaces the token: the old one stops working at once. */
  rotateConnection(id: string): Observable<ApiResponse<McpIssuedConnection>> {
    return this.http.post<ApiResponse<McpIssuedConnection>>(`${this.base}/connections/${id}/rotate`, {});
  }

  revokeConnection(id: string): Observable<ApiResponse<McpConnection>> {
    return this.http.delete<ApiResponse<McpConnection>>(`${this.base}/connections/${id}`);
  }

  listToolCalls(filters: McpToolCallFilters = {}): Observable<PaginatedResponse<McpToolCall>> {
    return this.http.get<PaginatedResponse<McpToolCall>>(`${this.base}/tool-calls`, {
      params: toHttpParams(filters),
    });
  }
}
