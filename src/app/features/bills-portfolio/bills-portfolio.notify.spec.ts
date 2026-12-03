import { describe, expect, it, vi } from 'vitest';
import { reportOutcome } from './bills-portfolio.notify';

describe('reportOutcome', () => {
  const message = { success: vi.fn(), error: vi.fn() };
  const translate = { instant: vi.fn((key: string) => `t:${key}`) };
  const ok = { ok: true, errorKey: null, detail: null, errors: {}, context: {} };

  it('shows the translated success message and answers true', () => {
    vi.clearAllMocks();

    const result = reportOutcome(message as never, translate as never, ok, 'portfolio.message.saved', { count: 2 });

    expect(result).toBe(true);
    expect(translate.instant).toHaveBeenCalledWith('portfolio.message.saved', { count: 2 });
    expect(message.success).toHaveBeenCalledWith('t:portfolio.message.saved');
    expect(message.error).not.toHaveBeenCalled();
  });

  it('shows the refusal with its context and answers false', () => {
    vi.clearAllMocks();

    const result = reportOutcome(
      message as never,
      translate as never,
      { ...ok, ok: false, errorKey: 'portfolio.error.ceiling', context: { limit: 5 } },
      'portfolio.message.saved',
    );

    expect(result).toBe(false);
    expect(translate.instant).toHaveBeenCalledWith('portfolio.error.ceiling', { limit: 5 });
    expect(message.error).toHaveBeenCalledWith('t:portfolio.error.ceiling');
    expect(message.success).not.toHaveBeenCalled();
  });

  it('falls back to the generic error key when the refusal has none', () => {
    vi.clearAllMocks();

    reportOutcome(message as never, translate as never, { ...ok, ok: false }, 'x');

    expect(translate.instant).toHaveBeenCalledWith('portfolio.error.generic', {});
  });
});
