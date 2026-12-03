import { NzMessageService } from 'ng-zorro-antd/message';
import { TranslateService } from '@core';
import { BpOutcome } from './bills-portfolio.util';

/**
 * Shows the result of a store write: the success message (an `portfolio.message.*` key), or the translated refusal.
 * Answers whether the write went through, so the caller can close its dialog.
 */
export function reportOutcome(
  message: NzMessageService,
  translate: TranslateService,
  outcome: BpOutcome,
  successKey: string,
  params: Record<string, string | number> = {},
): boolean {
  if (outcome.ok) {
    message.success(translate.instant(successKey, params));
    return true;
  }

  message.error(
    translate.instant(
      outcome.errorKey ?? 'portfolio.error.generic',
      outcome.context as Record<string, string | number>,
    ),
  );
  return false;
}
