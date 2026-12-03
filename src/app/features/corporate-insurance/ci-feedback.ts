import { inject, Service } from '@angular/core';
import { AbstractControl, FormGroup } from '@angular/forms';
import { NzMessageService } from 'ng-zorro-antd/message';
import { TranslateService } from '@core';
import { CiOutcome, messageParams } from './corporate-insurance.util';

/** Binds the field errors of a 422 to the controls of a form (dotted keys such as `sub_limits.0.amount` resolve through the group). */
export function bindFieldErrors(form: FormGroup, errors: Record<string, string[]>): void {
  for (const [path, messages] of Object.entries(errors)) {
    const control: AbstractControl | null = form.get(path);
    if (control !== null) {
      control.setErrors({ ...(control.errors ?? {}), server: messages[0] ?? true });
      control.markAsTouched();
    }
  }
}

/** The toasts of the module: a success text, or the translated refusal of an outcome. */
@Service()
export class CiFeedback {
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  success(key: string, params?: Record<string, string | number>): void {
    this.message.success(this.i18n.translate(key, params));
  }

  /** The text of the API `code` (`corporate_insurance.error.<code>`); a 422 with field errors points at the highlighted fields. */
  failure(outcome: CiOutcome): void {
    if (outcome.ok) {
      return;
    }
    const hasFieldErrors = Object.keys(outcome.errors).length > 0;
    const key = hasFieldErrors
      ? 'corporate_insurance.message.validation_error'
      : (outcome.errorKey ?? 'corporate_insurance.error.generic');
    this.message.error(this.i18n.translate(key, messageParams(outcome.context)));
  }
}
