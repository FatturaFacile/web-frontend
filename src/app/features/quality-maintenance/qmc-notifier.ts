import { inject, Service } from '@angular/core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { TranslateService } from '@core';
import { QmcOutcome, qmcErrorText } from './qmc.util';

/** The feedback of the screens of the module: the message the API writes on success and the refusal it sends on failure. */
@Service()
export class QmcNotifier {
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  /** Shows the outcome of a write; true when it worked. */
  outcome(outcome: QmcOutcome, successKey = 'QMC.UI.common.saved'): boolean {
    if (outcome.ok) {
      this.message.success(outcome.message ?? this.translate.instant(successKey));
    } else {
      this.message.error(outcome.error ?? this.translate.instant('QMC.UI.common.error'));
    }
    return outcome.ok;
  }

  /** Shows the refusal of a failed call (an observable that errored). */
  failure(error: unknown): void {
    this.message.error(qmcErrorText(error) ?? this.translate.instant('QMC.UI.common.error'));
  }

  /** The generic confirmation of a saved record. */
  saved(): void {
    this.message.success(this.translate.instant('QMC.UI.common.saved'));
  }

  success(text: string): void {
    this.message.success(text);
  }

  warning(key: string): void {
    this.message.warning(this.translate.instant(key));
  }
}
