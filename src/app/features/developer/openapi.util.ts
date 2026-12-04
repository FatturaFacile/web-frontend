import type { OpenApiDocument, OpenApiOperation } from '@core';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
export type HttpMethod = (typeof METHODS)[number];

/** One endpoint of the document, flattened for listing and filtering. */
export interface ExplorerOperation {
  key: string;
  method: HttpMethod;
  path: string;
  tag: string;
  summary: string;
  operation: OpenApiOperation;
}

export interface ExplorerGroup {
  tag: string;
  description: string;
  operations: ExplorerOperation[];
}

export const UNTAGGED = 'other';

export const METHOD_COLORS: Record<HttpMethod, string> = {
  get: 'blue',
  post: 'green',
  put: 'orange',
  patch: 'gold',
  delete: 'red',
};

/** Flattens the paths of an OpenAPI document into operations sorted by path then method. */
export function listOperations(document: OpenApiDocument): ExplorerOperation[] {
  const operations: ExplorerOperation[] = [];
  for (const [path, item] of Object.entries(document.paths ?? {})) {
    for (const method of METHODS) {
      const operation = item[method];
      if (!operation) {
        continue;
      }
      operations.push({
        key: `${method} ${path}`,
        method,
        path,
        tag: operation.tags?.[0] ?? UNTAGGED,
        summary: operation.summary ?? operation.operationId ?? '',
        operation,
      });
    }
  }
  return operations.sort((a, b) => a.path.localeCompare(b.path) || METHODS.indexOf(a.method) - METHODS.indexOf(b.method));
}

/** Operations that match every word of the search text in their method, path, summary, description or operation id. */
export function filterOperations(operations: ExplorerOperation[], search: string, tag: string | null): ExplorerOperation[] {
  const words = search.toLowerCase().split(/\s+/).filter((w) => w !== '');
  return operations.filter((entry) => {
    if (tag !== null && entry.tag !== tag) {
      return false;
    }
    const haystack = [entry.method, entry.path, entry.summary, entry.operation.description ?? '', entry.operation.operationId ?? ''].join(' ').toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Groups operations by their first tag, in the order the document declares the tags (untagged last). */
export function groupOperations(document: OpenApiDocument, operations: ExplorerOperation[]): ExplorerGroup[] {
  const declared = document.tags ?? [];
  const groups = new Map<string, ExplorerGroup>();
  for (const tag of declared) {
    groups.set(tag.name, { tag: tag.name, description: tag.description ?? '', operations: [] });
  }
  for (const entry of operations) {
    const group = groups.get(entry.tag) ?? { tag: entry.tag, description: '', operations: [] };
    group.operations.push(entry);
    groups.set(entry.tag, group);
  }
  return [...groups.values()]
    .filter((group) => group.operations.length > 0)
    .sort((a, b) => Number(a.tag === UNTAGGED) - Number(b.tag === UNTAGGED));
}

/** A ready-to-run curl command for an operation, authenticated with an API key placeholder. */
export function buildCurl(baseUrl: string, entry: ExplorerOperation, token = '<API_KEY>'): string {
  const lines = [`curl -X ${entry.method.toUpperCase()} "${baseUrl.replace(/\/$/, '')}${entry.path}"`, `  -H "Authorization: Bearer ${token}"`, `  -H "Accept: application/json"`];
  if (entry.operation.requestBody) {
    lines.push(`  -H "Content-Type: application/json"`, `  -d '{}'`);
  }
  return lines.join(' \\\n');
}

/** The security schemes an operation accepts, by name; empty when the document defines none for it. */
export function operationSecurity(entry: ExplorerOperation): string[] {
  return (entry.operation.security ?? []).flatMap((requirement) => Object.keys(requirement));
}
