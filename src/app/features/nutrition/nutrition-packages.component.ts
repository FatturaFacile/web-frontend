import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NU_REMINDER_CHANNELS, NuMeasurement, NuPackage, NuPackagePayload, NuRecord } from '@core';
import { TranslatePipe } from '@shared';
import { NutritionFeedbackComponent } from './nutrition-shared.components';
import { NutritionPackagesStore } from './nutrition.stores';
import {
  blankPackageForm,
  blankToNull,
  feedbackOf,
  NuFeedback,
  NuPackageFormValue,
  packageFormOf,
  packagePercent,
  packageStatusColor,
  packageUsable,
  todayIso,
  visitsOfPackage,
} from './nutrition.util';

type PackageDialog =
  { kind: 'create' } | { kind: 'edit'; item: NuPackage } | { kind: 'schedule'; item: NuPackage };

/**
 * Tab 4, care packages and follow-up automation: the packages of the patient with their visit consumption (derived from the visits linked to them),
 * the creation (first visit plus N follow-ups), the reminder settings, the next appointment and the manual reminder (WhatsApp, e-mail or both).
 */
@Component({
  selector: 'app-nutrition-packages',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    NutritionFeedbackComponent,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [NutritionPackagesStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (store.error(); as error) {
      <app-nutrition-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-nutrition-feedback>
    }

    <div class="toolbar">
      <button nz-button nzType="primary" data-test="new-package" (click)="openCreate()">
        {{ 'NUTRITION.PKG.new' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @for (item of store.packages(); track item.id) {
        <nz-card class="entry-card" [attr.data-test]="'package-' + item.id" [nzTitle]="item.name">
          <div class="tag-row">
            <nz-tag [nzColor]="statusColor(item)">{{
              'NUTRITION.V.PACKAGE_STATUS.' + item.status | translate
            }}</nz-tag>
            <nz-tag>{{
              'NUTRITION.V.REMINDER_CHANNEL.' + item.reminder_channel | translate
            }}</nz-tag>
          </div>
          <nz-progress
            [nzPercent]="percent(item)"
            [nzFormat]="visitsFormat(item)"
            data-test="package-progress"
          ></nz-progress>
          <p class="hint" data-test="package-usage">
            {{
              'NUTRITION.PKG.usage'
                | translate
                  : {
                      used: item.used_visits_count,
                      total: item.total_visits_count,
                      remaining: item.remaining_visits_count,
                    }
            }}
          </p>
          <dl class="facts">
            <div>
              <dt>{{ 'NUTRITION.PKG.price' | translate }}</dt>
              <dd>{{ item.total_price ?? 0 | currency: item.currency }}</dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.COL.validUntil' | translate }}</dt>
              <dd>
                {{
                  item.validity_expires_at ? (item.validity_expires_at | date: 'mediumDate') : '—'
                }}
              </dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.COL.nextVisit' | translate }}</dt>
              <dd data-test="package-next">
                {{
                  item.next_recommended_visit_date
                    ? (item.next_recommended_visit_date | date: 'mediumDate')
                    : '—'
                }}
              </dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.PKG.interval' | translate }}</dt>
              <dd>
                {{ 'NUTRITION.PKG.days' | translate: { count: item.follow_up_interval_days } }}
              </dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.PKG.reminderBefore' | translate }}</dt>
              <dd>{{ 'NUTRITION.PKG.days' | translate: { count: item.reminder_days_before } }}</dd>
            </div>
            <div>
              <dt>{{ 'NUTRITION.PKG.lastReminder' | translate }}</dt>
              <dd>
                {{
                  item.last_reminder_sent_at ? (item.last_reminder_sent_at | date: 'medium') : '—'
                }}
              </dd>
            </div>
          </dl>

          <h4 class="section-title">{{ 'NUTRITION.PKG.history' | translate }}</h4>
          <ul class="plain-list" [attr.data-test]="'history-' + item.id">
            @for (visit of visits(item); track visit.id) {
              <li>
                {{ visit.measured_at | date: 'medium' }} ·
                {{ 'NUTRITION.V.VISIT_TYPE.' + visit.visit_type | translate }}
              </li>
            } @empty {
              <li class="hint">{{ 'NUTRITION.EMPTY.packageVisits' | translate }}</li>
            }
          </ul>

          <div class="row-actions">
            <button
              nz-button
              nzSize="small"
              [attr.data-test]="'edit-' + item.id"
              [disabled]="!usable(item)"
              (click)="openEdit(item)"
            >
              {{ 'NUTRITION.PKG.editReminders' | translate }}
            </button>
            <button
              nz-button
              nzSize="small"
              [attr.data-test]="'schedule-' + item.id"
              [disabled]="!usable(item)"
              (click)="openSchedule(item)"
            >
              {{ 'NUTRITION.PKG.scheduleNext' | translate }}
            </button>
            <button
              nz-button
              nzSize="small"
              [attr.data-test]="'remind-' + item.id"
              [disabled]="!usable(item)"
              [nzLoading]="store.busy()"
              (click)="remind(item)"
            >
              {{ 'NUTRITION.PKG.remindNow' | translate }}
            </button>
            <button
              nz-button
              nzSize="small"
              nzDanger
              nz-popconfirm
              [attr.data-test]="'cancel-' + item.id"
              [disabled]="!usable(item)"
              [nzPopconfirmTitle]="'NUTRITION.PKG.confirmCancel' | translate"
              [nzOkText]="'NUTRITION.PKG.cancel' | translate"
              [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
              (nzOnConfirm)="cancel(item)"
            >
              {{ 'NUTRITION.PKG.cancel' | translate }}
            </button>
          </div>
        </nz-card>
      } @empty {
        <p class="hint" data-test="no-packages">{{ 'NUTRITION.EMPTY.packages' | translate }}</p>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="formDialogOpen()"
      [nzTitle]="
        (dialog()?.kind === 'edit' ? 'NUTRITION.PKG.editReminders' : 'NUTRITION.PKG.new')
          | translate
      "
      [nzOkText]="'NUTRITION.BTN.save' | translate"
      [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
      [nzOkDisabled]="form.invalid"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="saveForm()"
      (nzOnCancel)="dialog.set(null)"
    >
      <ng-container *nzModalContent>
        <app-nutrition-feedback [feedback]="dialogError()"></app-nutrition-feedback>
        <form [formGroup]="form" class="form-grid single" novalidate>
          <label class="field" for="nu-pkg-name">
            <span>{{ 'NUTRITION.PKG.name' | translate }} *</span>
            <input nz-input id="nu-pkg-name" maxlength="160" formControlName="name" />
          </label>
          @if (dialog()?.kind === 'create') {
            <label class="field" for="nu-pkg-follow">
              <span>{{ 'NUTRITION.PKG.followUps' | translate }}</span>
              <nz-input-number
                nzId="nu-pkg-follow"
                [nzMin]="0"
                [nzMax]="60"
                formControlName="follow_up_visits_included"
              ></nz-input-number>
              <span class="hint" data-test="total-visits">{{
                'NUTRITION.PKG.totalVisits' | translate: { count: totalVisits() }
              }}</span>
            </label>
            <label class="field" for="nu-pkg-currency">
              <span>{{ 'NUTRITION.PKG.currency' | translate }}</span>
              <nz-select nzId="nu-pkg-currency" formControlName="currency">
                <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
                <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
              </nz-select>
            </label>
          }
          <label class="field" for="nu-pkg-price">
            <span>{{ 'NUTRITION.PKG.price' | translate }} *</span>
            <nz-input-number
              nzId="nu-pkg-price"
              [nzMin]="0"
              [nzMax]="1000000"
              [nzStep]="10"
              formControlName="total_price"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-pkg-validity">
            <span>{{ 'NUTRITION.COL.validUntil' | translate }}</span>
            <input
              nz-input
              id="nu-pkg-validity"
              type="date"
              formControlName="validity_expires_at"
            />
          </label>
          <label class="field" for="nu-pkg-interval">
            <span>{{ 'NUTRITION.PKG.interval' | translate }}</span>
            <nz-input-number
              nzId="nu-pkg-interval"
              [nzMin]="1"
              [nzMax]="365"
              formControlName="follow_up_interval_days"
            ></nz-input-number>
          </label>
          <label class="field" for="nu-pkg-channel">
            <span>{{ 'NUTRITION.PKG.channel' | translate }}</span>
            <nz-select nzId="nu-pkg-channel" formControlName="reminder_channel">
              @for (channel of channels; track channel) {
                <nz-option
                  [nzValue]="channel"
                  [nzLabel]="'NUTRITION.V.REMINDER_CHANNEL.' + channel | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="nu-pkg-before">
            <span>{{ 'NUTRITION.PKG.reminderBefore' | translate }}</span>
            <nz-input-number
              nzId="nu-pkg-before"
              [nzMin]="0"
              [nzMax]="30"
              formControlName="reminder_days_before"
            ></nz-input-number>
          </label>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="dialog()?.kind === 'schedule'"
      [nzTitle]="'NUTRITION.PKG.scheduleNext' | translate"
      [nzOkText]="'NUTRITION.BTN.save' | translate"
      [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
      [nzOkDisabled]="!scheduleDate()"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="saveSchedule()"
      (nzOnCancel)="dialog.set(null)"
    >
      <ng-container *nzModalContent>
        <app-nutrition-feedback [feedback]="dialogError()"></app-nutrition-feedback>
        <label class="field" for="nu-pkg-schedule">
          <span>{{ 'NUTRITION.COL.nextVisit' | translate }}</span>
          <input
            nz-input
            id="nu-pkg-schedule"
            type="date"
            [min]="today"
            [ngModel]="scheduleDate()"
            (ngModelChange)="scheduleDate.set($event)"
          />
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class NutritionPackagesComponent implements OnInit {
  protected readonly store = inject(NutritionPackagesStore);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly record = input.required<NuRecord>();
  /** A package changed the patient header (the active package and its progress). */
  readonly changed = output<void>();

  protected readonly channels = NU_REMINDER_CHANNELS;
  protected readonly today = todayIso();
  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly dialog = signal<PackageDialog | null>(null);
  protected readonly dialogError = signal<NuFeedback | null>(null);
  protected readonly scheduleDate = signal('');

  protected readonly form = this.fb.group({
    name: this.fb.control('', [Validators.required, Validators.maxLength(160)]),
    follow_up_visits_included: this.fb.control<number | null>(3, [
      Validators.min(0),
      Validators.max(60),
    ]),
    total_price: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    currency: this.fb.control('EUR'),
    validity_expires_at: this.fb.control(''),
    follow_up_interval_days: this.fb.control<number | null>(30, [
      Validators.min(1),
      Validators.max(365),
    ]),
    reminder_channel: this.fb.control<NuPackage['reminder_channel']>('email'),
    reminder_days_before: this.fb.control<number | null>(2, [
      Validators.min(0),
      Validators.max(30),
    ]),
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly totalVisits = computed(
    () => (this.formValue().follow_up_visits_included ?? 0) + 1,
  );
  protected readonly formDialogOpen = computed(() => {
    const kind = this.dialog()?.kind;
    return kind === 'create' || kind === 'edit';
  });

  ngOnInit(): Promise<void> {
    return this.store.load(this.record().id);
  }

  protected percent(item: NuPackage): number {
    return packagePercent(item);
  }

  protected visitsFormat(item: NuPackage): () => string {
    return () => `${item.used_visits_count} / ${item.total_visits_count}`;
  }

  protected statusColor(item: NuPackage): string {
    return packageStatusColor(item.status);
  }

  protected usable(item: NuPackage): boolean {
    return packageUsable(item);
  }

  protected visits(item: NuPackage): NuMeasurement[] {
    return visitsOfPackage(this.store.visits(), item.id);
  }

  protected openCreate(): void {
    this.dialogError.set(null);
    this.form.reset(blankPackageForm());
    this.dialog.set({ kind: 'create' });
  }

  protected openEdit(item: NuPackage): void {
    this.dialogError.set(null);
    this.form.reset(packageFormOf(item));
    this.dialog.set({ kind: 'edit', item });
  }

  protected openSchedule(item: NuPackage): void {
    this.dialogError.set(null);
    this.scheduleDate.set(item.next_recommended_visit_date ?? '');
    this.dialog.set({ kind: 'schedule', item });
  }

  protected async saveForm(): Promise<void> {
    const dialog = this.dialog();
    if (!dialog || dialog.kind === 'schedule' || this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue() as NuPackageFormValue;
    const common = {
      name: value.name.trim(),
      total_price: value.total_price ?? 0,
      validity_expires_at: blankToNull(value.validity_expires_at),
      follow_up_interval_days: value.follow_up_interval_days,
      reminder_channel: value.reminder_channel,
      reminder_days_before: value.reminder_days_before ?? 0,
    };
    const outcome =
      dialog.kind === 'create'
        ? await this.store.create(this.record().id, {
            ...common,
            follow_up_visits_included: value.follow_up_visits_included ?? 0,
            currency: value.currency,
          } satisfies NuPackagePayload)
        : await this.store.update(this.record().id, dialog.item.id, common);

    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.packageSaved'));
      return;
    }
    this.dialog.set(null);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.packageSaved'));
    this.changed.emit();
  }

  protected async saveSchedule(): Promise<void> {
    const dialog = this.dialog();
    if (!dialog || dialog.kind !== 'schedule' || !this.scheduleDate()) {
      return;
    }
    const outcome = await this.store.scheduleNext(
      this.record().id,
      dialog.item.id,
      this.scheduleDate(),
    );
    if (!outcome.ok) {
      this.dialogError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.visitScheduled'));
      return;
    }
    this.dialog.set(null);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.visitScheduled'));
    this.changed.emit();
  }

  protected async remind(item: NuPackage): Promise<void> {
    const outcome = await this.store.remind(this.record().id, item.id);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.reminderSent'));
  }

  protected async cancel(item: NuPackage): Promise<void> {
    const outcome = await this.store.cancel(this.record().id, item.id);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.packageCancelled'));
    if (outcome.ok) {
      this.changed.emit();
    }
  }
}
