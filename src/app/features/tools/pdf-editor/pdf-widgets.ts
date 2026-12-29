/** Turns the form annotations pdf.js reports into the boxes the editor shows over a page. */
import type { Box, FieldKind, FieldValue, FieldValues, FieldWidget } from './editor-model';

/** The parts of a pdf.js widget annotation the editor reads. */
export interface WidgetAnnotation {
  id: string;
  subtype?: string;
  fieldType?: string;
  fieldName?: string;
  rect: number[];
  fieldValue?: unknown;
  readOnly?: boolean;
  hidden?: boolean;
  multiLine?: boolean;
  maxLen?: number;
  password?: boolean;
  checkBox?: boolean;
  radioButton?: boolean;
  pushButton?: boolean;
  exportValue?: string;
  buttonValue?: string | null;
  multiSelect?: boolean;
  options?: { exportValue: string; displayValue: string }[];
  defaultAppearanceData?: { fontSize?: number };
}

export interface PageWidgets {
  widgets: FieldWidget[];
  /** The value each field has in the file. */
  values: Record<string, FieldValue>;
}

const OFF = 'Off';

const texts = (value: unknown): string[] => {
  const list: unknown[] = Array.isArray(value) ? value : [value];
  return list.filter((entry): entry is string => typeof entry === 'string');
};

function kindOf(annotation: WidgetAnnotation): FieldKind | null {
  switch (annotation.fieldType) {
    case 'Tx':
      return 'text';
    case 'Ch':
      return 'choice';
    case 'Btn':
      if (annotation.pushButton === true) {
        return null;
      }
      return annotation.radioButton === true ? 'radio' : 'checkbox';
    default:
      // Signature fields cannot be filled in here.
      return null;
  }
}

/** Reads the fields of one page. `toBox` turns a PDF rectangle into page units. */
export function pageWidgets(
  annotations: readonly WidgetAnnotation[],
  page: number,
  toBox: (rect: number[]) => Box,
): PageWidgets {
  const widgets: FieldWidget[] = [];
  const values: Record<string, FieldValue> = {};
  for (const annotation of annotations) {
    const kind = kindOf(annotation);
    const name = annotation.fieldName;
    if (annotation.subtype !== 'Widget' || kind === null || !name || annotation.hidden === true) {
      continue;
    }
    const onValue = (kind === 'radio' ? annotation.buttonValue : annotation.exportValue) ?? '';
    widgets.push({
      id: annotation.id,
      name,
      page,
      box: toBox(annotation.rect),
      kind,
      readOnly: annotation.readOnly === true,
      multiline: annotation.multiLine === true,
      multiple: annotation.multiSelect === true,
      password: annotation.password === true,
      maxLength: annotation.maxLen ? annotation.maxLen : null,
      fontSize: annotation.defaultAppearanceData?.fontSize || null,
      options: (annotation.options ?? []).map((option) => ({
        value: option.exportValue,
        label: option.displayValue,
      })),
      onValue,
    });
    const held = texts(annotation.fieldValue);
    if (kind === 'text') {
      values[name] ??= held[0] ?? '';
    } else if (kind === 'choice') {
      values[name] ??= annotation.multiSelect === true ? held : (held[0] ?? '');
    } else {
      const checked = onValue !== OFF && held[0] === onValue;
      if (kind === 'radio') {
        if (checked || values[name] === undefined) {
          values[name] = checked ? onValue : '';
        }
      } else {
        values[name] = values[name] === true || checked;
      }
    }
  }
  return { widgets, values };
}

/**
 * Check boxes that share a name but not their value exclude each other, so they are edited as radio buttons. Call it
 * once with the fields of every page.
 */
export function unifyCheckBoxes(
  widgets: readonly FieldWidget[],
  values: FieldValues,
  annotations: readonly WidgetAnnotation[],
): { widgets: FieldWidget[]; values: FieldValues } {
  const exports = new Map<string, Set<string>>();
  for (const widget of widgets.filter((candidate) => candidate.kind === 'checkbox')) {
    exports.set(widget.name, (exports.get(widget.name) ?? new Set()).add(widget.onValue));
  }
  const exclusive = new Set(
    [...exports].filter(([, found]) => found.size > 1).map(([name]) => name),
  );
  const next: Record<string, FieldValue> = { ...values };
  for (const name of exclusive) {
    const checked = annotations.find(
      (annotation) =>
        annotation.fieldName === name && texts(annotation.fieldValue)[0] === annotation.exportValue,
    );
    next[name] = checked?.exportValue ?? '';
  }
  return {
    widgets: widgets.map((widget) =>
      exclusive.has(widget.name) ? { ...widget, kind: 'radio' } : widget,
    ),
    values: next,
  };
}
