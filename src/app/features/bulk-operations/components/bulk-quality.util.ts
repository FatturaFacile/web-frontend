/** Colour of the tag of a rule severity. */
export function severityColor(severity: string): string {
  switch (severity) {
    case 'error':
      return 'error';
    case 'warning':
      return 'warning';
    default:
      return 'processing';
  }
}

/** Colour of the quality score circle: the lower the score, the stronger the warning. */
export function scoreColor(score: number): string {
  if (score >= 90) {
    return 'var(--ant-color-success)';
  }
  return score >= 70 ? 'var(--ant-color-warning)' : 'var(--ant-color-error)';
}
