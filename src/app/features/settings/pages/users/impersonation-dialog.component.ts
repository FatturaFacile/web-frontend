import { Component, effect, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { I18nService, IamApiService, SessionRestartService, UserResource } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { firstValueFrom } from 'rxjs';
import { reportAccessError } from '../access/access-ui.util';

/** Longest impersonation the API grants, in minutes. */
export const IMPERSONATION_MAX_MINUTES = 30;

/**
 * Opens and closes the audited impersonation of a member. The consent of the member must be referenced and the grant
 * lasts 30 minutes at most. Once it starts the app restarts as the member; the banner of the app shows its end and leaves it.
 */
@Component({
  selector: 'app-impersonation-dialog',
  imports: [
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="member() !== null"
      [nzTitle]="('IAM.IMPERSONATE_TITLE' | translate) + ': ' + (member()?.name ?? '')"
      [nzFooter]="null"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-alert
          class="mb-3"
          nzType="warning"
          nzShowIcon
          [nzMessage]="'IAM.IMPERSONATE_WARNING' | translate"
        />
        <form nz-form nzLayout="vertical" [formGroup]="form" (ngSubmit)="confirmStart()">
          <nz-form-item>
            <nz-form-label nzFor="impersonation-consent" nzRequired>{{
              'IAM.IMPERSONATE_CONSENT' | translate
            }}</nz-form-label>
            <nz-form-control>
              <input
                id="impersonation-consent"
                nz-input
                formControlName="consent"
                maxlength="255"
                autocomplete="off"
              />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="impersonation-minutes" nzRequired>{{
              'IAM.IMPERSONATE_MINUTES' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="impersonation-minutes"
                formControlName="minutes"
                [nzMin]="1"
                [nzMax]="maxMinutes"
              />
            </nz-form-control>
          </nz-form-item>
          <button
            nz-button
            nzType="primary"
            nzDanger
            type="submit"
            data-test="start-impersonation"
            [disabled]="form.invalid || busy()"
          >
            {{ 'IAM.IMPERSONATE_START' | translate }}
          </button>
          <button
            nz-button
            type="button"
            class="ml-2"
            data-test="end-impersonation"
            [disabled]="busy()"
            (click)="confirmEnd()"
          >
            {{ 'IAM.IMPERSONATE_END' | translate }}
          </button>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class ImpersonationDialogComponent {
  private readonly iam = inject(IamApiService);
  private readonly session = inject(SessionRestartService);
  private readonly modals = inject(NzModalService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** The member to act for; `null` keeps the dialog closed. */
  readonly member = input<UserResource | null>(null);
  readonly closed = output<void>();

  protected readonly maxMinutes = IMPERSONATION_MAX_MINUTES;
  protected readonly busy = signal(false);
  protected readonly form = this.fb.group({
    consent: this.fb.control('', [
      Validators.required,
      Validators.pattern(/\S/),
      Validators.maxLength(255),
    ]),
    minutes: this.fb.control(IMPERSONATION_MAX_MINUTES, [
      Validators.required,
      Validators.min(1),
      Validators.max(IMPERSONATION_MAX_MINUTES),
      Validators.pattern(/^\d+$/),
    ]),
  });

  constructor() {
    // A consent belongs to one member: nothing is carried over to the next one.
    effect(() => {
      this.member();
      this.form.reset();
    });
  }

  protected confirmStart(): void {
    const member = this.member();
    if (member === null || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { consent, minutes } = this.form.getRawValue();
    this.modals.confirm({
      nzTitle: this.i18n.translate('IAM.IMPERSONATE_START_CONFIRM', { name: member.name, minutes }),
      nzOkText: this.i18n.translate('IAM.IMPERSONATE_START'),
      nzCancelText: this.i18n.translate('COMMON.CANCEL'),
      nzOkDanger: true,
      nzOnOk: () =>
        this.run(async () => {
          await firstValueFrom(
            this.iam.startImpersonation(member.id, {
              consent_reference: consent.trim(),
              ttl_minutes: minutes,
            }),
          );
          this.session.restart();
        }),
    });
  }

  protected confirmEnd(): void {
    const member = this.member();
    if (member === null) {
      return;
    }
    this.modals.confirm({
      nzTitle: this.i18n.translate('IAM.IMPERSONATE_END_CONFIRM', { name: member.name }),
      nzOkText: this.i18n.translate('IAM.IMPERSONATE_END'),
      nzCancelText: this.i18n.translate('COMMON.CANCEL'),
      nzOkDanger: true,
      nzOnOk: () =>
        this.run(async () => {
          await firstValueFrom(this.iam.endImpersonation(member.id));
          this.message.success(this.i18n.translate('IAM.IMPERSONATE_ENDED'));
        }),
    });
  }

  private async run(task: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await task();
    } catch (err) {
      reportAccessError(err, this.message, this.i18n);
    } finally {
      this.busy.set(false);
    }
  }
}
