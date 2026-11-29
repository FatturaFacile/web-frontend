import { inject, Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { TranslateService } from '@core';
import { DairyOutcome } from './dairy-cheese.util';

/** Shows the result of a write as a toast: the success text, or the translated refusal with the detail the API sent. */
@Injectable({ providedIn: 'root' })
export class DairyFeedback {
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  /** Returns whether the write succeeded, so callers can close their dialog. */
  report(
    outcome: DairyOutcome,
    successKey: string,
    params?: Record<string, string | number>,
  ): boolean {
    if (outcome.ok) {
      this.message.success(this.translate.instant(successKey, params));
      return true;
    }
    const text = this.translate.instant(outcome.errorKey ?? 'DAIRY.ERROR.GENERIC');
    this.message.error(outcome.detail ? `${text} ${outcome.detail}` : text);
    return false;
  }
}
