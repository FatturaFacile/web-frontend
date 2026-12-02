import { HttpResponse } from '@angular/common/http';

/** File name of a `Content-Disposition: attachment; filename="..."` header, or the fallback. */
export function filenameFromResponse(response: HttpResponse<Blob>, fallback: string): string {
  const header = response.headers.get('Content-Disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(header);
  return sanitizeFilename(match?.[1] ?? fallback);
}

/** Keeps a name the server (or the user) chose from steering the saved file to another place or extension. */
export function sanitizeFilename(name: string): string {
  const withoutControls = Array.from(name, (char) => (char.charCodeAt(0) < 32 ? '_' : char)).join('');
  const cleaned = withoutControls.replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '').trim();
  return cleaned === '' ? 'download' : cleaned.slice(0, 200);
}

/** Saves a fetched blob through a temporary link: the bearer-authenticated download behaves like a normal one. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sanitizeFilename(filename);
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Human readable size (`1.5 MB`); sizes are numbers, not text, so no translation is involved. */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return '';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
