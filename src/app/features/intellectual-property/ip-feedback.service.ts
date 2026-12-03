import { inject, Injectable } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { firstValueFrom, Observable } from 'rxjs';
import { IpEnvelope, TranslateService } from '@core';
import { failureOf, IP_OK, IpOutcome } from './intellectual-property.util';

/** What a guarded call answers: the data on success, the outcome (translated error key, field errors) either way. */
export interface IpAttempt<T> {
  data: T | null;
  outcome: IpOutcome;
}

/**
 * Runs the writes of the module and tells the user what happened: a translated toast on success, the translated refusal
 * (API problem `code`) on failure. Every text comes from the seeded dictionaries.
 */
@Injectable({ providedIn: 'root' })
export class IpFeedbackService {
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  async attempt<T>(
    source: Observable<IpEnvelope<T>>,
    successKey: string | null,
  ): Promise<IpAttempt<T>> {
    try {
      const response = await firstValueFrom(source);
      if (successKey !== null) {
        this.message.success(this.translate.instant(successKey));
      }
      return { data: response.data, outcome: IP_OK };
    } catch (error) {
      const outcome = await failureOf(error);
      this.fail(outcome);
      return { data: null, outcome };
    }
  }

  fail(outcome: IpOutcome): void {
    const text = this.translate.instant(outcome.errorKey ?? 'intellectualProperty.error.generic');
    this.message.error(outcome.detail ? `${text} ${outcome.detail}` : text);
  }
}
