import { NzMessageService } from 'ng-zorro-antd/message';
import { TranslateService } from '@core';
import { IotOutcome } from './iot-andon.util';

/**
 * Shows the result of a store write: the success message (an `iot.message.*` key) or the translated refusal.
 * Answers whether the write went through, so the caller can close its dialog.
 */
export function reportOutcome(
  message: NzMessageService,
  translate: TranslateService,
  outcome: IotOutcome,
  successKey: string,
): boolean {
  if (outcome.ok) {
    message.success(translate.instant(successKey));
    return true;
  }

  message.error(translate.instant(outcome.errorKey ?? 'iot.error.generic'));
  return false;
}
