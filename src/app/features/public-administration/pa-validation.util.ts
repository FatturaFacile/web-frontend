import { HttpErrorResponse } from '@angular/common/http';
import { PaValidationIssue } from '@core';
import { PaFieldTarget, paFieldTarget } from './pa-invoice.form';

/** Fields of a 422 of the SDI send that the public administration rules own. */
const PA_SEND_FIELDS = [
  /^contact\.sdi_code$/,
  /^pa_cig$/,
  /^pa_cup$/,
  /^items\.\d+\.pa_(cig|cup)$/,
  /^split_payment$/,
  /^nso_order_id$/,
  /^invoice$/,
];

/** Whether a failed SDI send is a refusal of the PA rules (its `errors` carry one of their fields): the pre-send check then opens. */
export function isPaSendError(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 422) {
    return false;
  }
  const errors = (error.error as { errors?: Record<string, unknown> } | null)?.errors;
  return (
    !!errors &&
    Object.keys(errors).some((key) => PA_SEND_FIELDS.some((pattern) => pattern.test(key)))
  );
}

/** A blocking issue ready to show: its message (localised by the API), the line it concerns (1-based) and where to go. */
export interface PaIssueView {
  message: string;
  line: number | null;
  target: PaFieldTarget;
}

export function issueView(issue: PaValidationIssue): PaIssueView {
  const target = paFieldTarget(issue.field);
  return {
    message: issue.message,
    line: issue.line ?? (target.kind === 'line' ? target.index + 1 : null),
    target,
  };
}

/** The issues that point to a field, before the ones that do not (they are general ones). */
export function sortedIssueViews(issues: PaValidationIssue[]): PaIssueView[] {
  const views = issues.map(issueView);
  return [
    ...views.filter((v) => v.target.kind !== 'none'),
    ...views.filter((v) => v.target.kind === 'none'),
  ];
}
