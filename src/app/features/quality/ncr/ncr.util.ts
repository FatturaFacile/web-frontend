import {
  EightDContent,
  FiveWhysContent,
  FIVE_W_TWO_H,
  ISHIKAWA_CATEGORIES,
  IshikawaCategory,
  IshikawaContent,
  NcrCapaStatus,
  NcrRcaContent,
  NcrRcaMethod,
  NcrSeverity,
  NcrStatus,
  NCR_STEP_STATUSES,
  NCR_TRANSITIONS,
} from '@core';

export const NCR_STATUS_COLORS: Readonly<Record<NcrStatus, string>> = {
  open: 'blue',
  investigating: 'geekblue',
  containment: 'orange',
  rca_in_progress: 'purple',
  capa_in_progress: 'cyan',
  verification: 'gold',
  closed: 'green',
  cancelled: 'default',
};

export const NCR_SEVERITY_COLORS: Readonly<Record<NcrSeverity, string>> = {
  minor: 'default',
  major: 'orange',
  critical: 'red',
};

export const CAPA_STATUS_COLORS: Readonly<Record<NcrCapaStatus, string>> = {
  open: 'blue',
  in_progress: 'cyan',
  completed: 'gold',
  verified: 'green',
  ineffective: 'red',
  cancelled: 'default',
};

/** Index of the stepper position of a status (a cancelled record shows no progress). */
export function stepIndex(status: NcrStatus): number {
  if (status === 'investigating') {
    return 0;
  }

  return Math.max(0, NCR_STEP_STATUSES.indexOf(status));
}

/** The workflow moves available from a status (empty when the record is closed or cancelled). */
export function nextStatuses(status: NcrStatus): readonly NcrStatus[] {
  return NCR_TRANSITIONS[status] ?? [];
}

export function emptyFiveWhys(): FiveWhysContent {
  return { whys: [{ question: null, answer: '' }] };
}

export function emptyIshikawa(): IshikawaContent {
  return {
    categories: Object.fromEntries(
      ISHIKAWA_CATEGORIES.map((category) => [category, []]),
    ) as unknown as IshikawaContent['categories'],
  };
}

export function emptyEightD(): EightDContent {
  return {
    d1: { leader: null, sponsor: null, members: [] },
    d2: Object.fromEntries(FIVE_W_TWO_H.map((key) => [key, null])),
    d3: { actions: [] },
    d4: { root_cause: null, escape_point: null, analysis_ids: [] },
    d5: { selected_actions: [] },
    d6: { implementation: null, validation: null },
    d7: { measures: [] },
    d8: { recognition: null, signed_off_by: null, closed: false },
  };
}

export function emptyContent(method: NcrRcaMethod): NcrRcaContent {
  switch (method) {
    case 'five_whys':
      return emptyFiveWhys();
    case 'ishikawa':
      return emptyIshikawa();
    case 'eight_d':
      return emptyEightD();
  }
}

/** Number of identified causes (main plus sub causes) of a fishbone. */
export function ishikawaCauseCount(content: IshikawaContent): number {
  return ISHIKAWA_CATEGORIES.reduce(
    (total, category) =>
      total +
      (content.categories[category] ?? []).reduce(
        (sum, cause) => sum + 1 + cause.sub_causes.length,
        0,
      ),
    0,
  );
}

export interface FishboneBone {
  readonly category: IshikawaCategory;
  /** Anchor of the bone on the spine. */
  readonly x: number;
  readonly top: boolean;
  readonly labels: readonly string[];
}

/**
 * Geometry of the fishbone: three categories above and three below the spine, evenly spaced along it.
 * The labels list the main causes of the category (sub causes are shown in the structured editor).
 */
export function fishboneBones(content: IshikawaContent, width: number): FishboneBone[] {
  const usable = width - 220;
  const step = usable / 3;

  return ISHIKAWA_CATEGORIES.map((category, index) => ({
    category,
    x: 60 + step * (index % 3) + step / 2,
    top: index < 3,
    labels: (content.categories[category] ?? []).map((cause) => cause.text),
  }));
}

/** Opens a blob in a new tab (preview) or downloads it, then releases the object URL. */
export function openBlob(blob: Blob, fileName: string | null): void {
  const url = URL.createObjectURL(blob);
  if (fileName === null) {
    window.open(url, '_blank', 'noopener');
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
  }

  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Human readable size of a file. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
