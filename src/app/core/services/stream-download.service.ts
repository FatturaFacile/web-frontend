import { HttpClient, HttpEventType, HttpParams } from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { filter, map, Observable } from 'rxjs';

export interface DownloadProgress {
  /** 0..100, or null while the size of the file is unknown (a streamed response has no Content-Length). */
  percent: number | null;
  loaded: number;
  done: boolean;
}

/** The file name of a Content-Disposition header (RFC 6266 `filename` and `filename*`), or null. */
export function fileNameFromDisposition(header: string | null): string | null {
  if (header === null) {
    return null;
  }
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      return null;
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);

  return plain ? plain[1].trim() : null;
}

/**
 * Downloads a file from the API with progress and hands it to the browser as a file save, so a large export never navigates away or
 * blocks the page. The request carries the usual interceptors (credentials, tenant header), which a plain link would not. The body is
 * received as a Blob chunk by chunk by the browser (not built as a string), and the object URL is released right after the click.
 */
@Service()
export class StreamDownloadService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  /** `path` is relative to the API base (for example `/platform/tasks/{id}/download`). Emits progress, then a final `done` event. */
  download(
    path: string,
    params: Record<string, string> = {},
    fallbackName = 'download',
  ): Observable<DownloadProgress> {
    return this.http
      .get(`${environment.apiBaseUrl}${path}`, {
        params: new HttpParams({ fromObject: params }),
        observe: 'events',
        reportProgress: true,
        responseType: 'blob',
      })
      .pipe(
        filter(
          (event) =>
            event.type === HttpEventType.DownloadProgress || event.type === HttpEventType.Response,
        ),
        map((event): DownloadProgress => {
          if (event.type === HttpEventType.DownloadProgress) {
            return {
              percent: event.total
                ? Math.min(99, Math.round((event.loaded / event.total) * 100))
                : null,
              loaded: event.loaded,
              done: false,
            };
          }
          if (event.type === HttpEventType.Response && event.body) {
            this.save(
              event.body,
              fileNameFromDisposition(event.headers.get('Content-Disposition')) ?? fallbackName,
            );
          }

          return {
            percent: 100,
            loaded: event.type === HttpEventType.Response ? (event.body?.size ?? 0) : 0,
            done: true,
          };
        }),
      );
  }

  private save(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    link.style.display = 'none';
    this.document.body.appendChild(link);
    link.click();
    link.remove();
    // The browser has started reading the blob once the click is dispatched; release it on the next task.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
