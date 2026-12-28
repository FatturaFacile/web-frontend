/** Why a chosen file was not accepted. */
export type FileRejectionReason = 'type' | 'size' | 'count';

/** A file the dropzone refused, with the reason. */
export interface FileRejection {
  file: File;
  reason: FileRejectionReason;
}

export interface FileSelectionRules {
  /** Extensions (`.xml`), MIME types (`application/pdf`) or MIME families (`image/*`); empty accepts all. */
  accept: readonly string[];
  /** The largest size in bytes, or null for no limit. */
  maxSize: number | null;
  multiple: boolean;
}

export interface FileSelection {
  accepted: File[];
  rejected: FileRejection[];
}

/** True when the name or the MIME type of the file matches one of the entries of the accept list. */
export function matchesAccept(file: File, accept: readonly string[]): boolean {
  if (accept.length === 0) {
    return true;
  }
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept.some((entry) => {
    const rule = entry.trim().toLowerCase();
    if (rule.startsWith('.')) {
      return name.endsWith(rule);
    }
    if (rule.endsWith('/*')) {
      return type.startsWith(rule.slice(0, -1));
    }
    return type === rule;
  });
}

/** Splits the chosen files into the accepted and the refused ones; without `multiple` only one is accepted. */
export function selectFiles(files: readonly File[], rules: FileSelectionRules): FileSelection {
  const selection: FileSelection = { accepted: [], rejected: [] };
  for (const file of files) {
    if (!matchesAccept(file, rules.accept)) {
      selection.rejected.push({ file, reason: 'type' });
    } else if (rules.maxSize !== null && file.size > rules.maxSize) {
      selection.rejected.push({ file, reason: 'size' });
    } else if (!rules.multiple && selection.accepted.length > 0) {
      selection.rejected.push({ file, reason: 'count' });
    } else {
      selection.accepted.push(file);
    }
  }
  return selection;
}

/** A short size such as "512 KB" or "2.5 MB". */
export function formatFileSize(bytes: number): string {
  const megabyte = 1024 * 1024;
  return bytes >= megabyte
    ? `${Math.round((bytes / megabyte) * 10) / 10} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
