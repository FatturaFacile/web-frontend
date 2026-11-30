import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  FEE_CHANNELS,
  FeeCampaign,
  FeeCampaignItemRow,
  FeeCampaignPreviewRow,
  FeeCampaignRequest,
  FeeCampaignSummary,
  FeeChannel,
  isFeeCampaignRunning,
  NonProfitApiService,
  NonProfitJurisdiction,
  TranslateService,
} from '@core';
import { AssociationsExtraApiService } from '@core/api/associations-extra-api.service';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { toIsoDate } from '@shared/utils/iso-date';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { forkJoin, Subscription, switchMap, takeWhile, tap, timer } from 'rxjs';

/** Seconds between two reads of the progress of a campaign running on the queue. */
export const FEE_CAMPAIGN_POLL_SECONDS = 2;

interface MembershipTypeOption {
  id: string;
  name: string;
}

/**
 * One-click annual membership fee campaign: 1. year, dates, categories and channel; 2. the fee of every member with the household discounts and the waived
 * members; 3. the run with its progress, the invoices and the download of the payment notices (Swiss QR-bill, with the open-amount donation slip when asked).
 */
@Component({
  selector: 'app-fee-campaign-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzStepsModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'NONPROFIT.WIZARD.TITLE' | translate"
      [subtitle]="'NONPROFIT.WIZARD.SUBTITLE' | translate"
    />

    <nz-steps [nzCurrent]="step()" class="wizard-steps">
      <nz-step [nzTitle]="'NONPROFIT.WIZARD.STEP_CONFIGURE' | translate" />
      <nz-step [nzTitle]="'NONPROFIT.WIZARD.STEP_PREVIEW' | translate" />
      <nz-step [nzTitle]="'NONPROFIT.WIZARD.STEP_RUN' | translate" />
    </nz-steps>

    @if (step() === 0) {
      <nz-card>
        <form nz-form nzLayout="vertical" [formGroup]="form" (ngSubmit)="loadPreview()">
          <nz-form-item>
            <nz-form-label nzRequired>{{
              'NONPROFIT.WIZARD.FISCAL_YEAR' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-input-number formControlName="fiscal_year" [nzMin]="2000" [nzMax]="2100" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{
              'NONPROFIT.WIZARD.CAMPAIGN_NAME' | translate
            }}</nz-form-label>
            <nz-form-control>
              <input nz-input formControlName="campaign_name" maxlength="255" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{
              'NONPROFIT.WIZARD.BILLING_DATE' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-date-picker formControlName="billing_date" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'NONPROFIT.WIZARD.DUE_DATE' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'NONPROFIT.WIZARD.DUE_AFTER_BILLING' | translate">
              <nz-date-picker formControlName="due_date" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label>{{ 'NONPROFIT.WIZARD.CATEGORIES' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select
                formControlName="membership_type_ids"
                nzMode="multiple"
                [nzPlaceHolder]="'NONPROFIT.WIZARD.ALL_CATEGORIES' | translate"
              >
                @for (type of membershipTypes(); track type.id) {
                  <nz-option [nzValue]="type.id" [nzLabel]="type.name" />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'NONPROFIT.WIZARD.CHANNEL' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="payment_channel">
                @for (channel of channels(); track channel) {
                  <nz-option
                    [nzValue]="channel"
                    [nzLabel]="'NONPROFIT.CHANNEL.' + channel | translate"
                  />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          @if (jurisdiction() === 'CH') {
            <nz-form-item>
              <nz-form-label>{{ 'NONPROFIT.WIZARD.OPEN_AMOUNT' | translate }}</nz-form-label>
              <nz-form-control [nzExtra]="'NONPROFIT.WIZARD.OPEN_AMOUNT_HINT' | translate">
                <nz-switch formControlName="include_open_amount_donation_slip" />
              </nz-form-control>
            </nz-form-item>
          }
          <button
            nz-button
            nzType="primary"
            type="submit"
            [disabled]="form.invalid || busy()"
            [nzLoading]="busy()"
          >
            {{ 'NONPROFIT.WIZARD.NEXT' | translate }}
          </button>
        </form>
      </nz-card>
    }

    @if (step() === 1) {
      <nz-card>
        <div class="summary-line">
          <nz-statistic
            [nzValue]="preview().length"
            [nzTitle]="'NONPROFIT.WIZARD.MEMBERS' | translate"
          />
          <nz-statistic
            [nzValue]="payingCount()"
            [nzTitle]="'NONPROFIT.WIZARD.PAYING' | translate"
          />
          <nz-statistic
            [nzValue]="waivedCount()"
            [nzTitle]="'NONPROFIT.WIZARD.WAIVED' | translate"
          />
          <nz-statistic
            [nzValue]="previewTotal() | money: currency()"
            [nzTitle]="'NONPROFIT.WIZARD.TOTAL' | translate"
          />
        </div>
        <nz-table #previewTable [nzData]="preview()" nzSize="small" [nzPageSize]="20">
          <thead>
            <tr>
              <th>{{ 'NONPROFIT.COL.member' | translate }}</th>
              <th>{{ 'NONPROFIT.COL.category' | translate }}</th>
              <th>{{ 'NONPROFIT.COL.household' | translate }}</th>
              <th class="amount">{{ 'NONPROFIT.COL.base' | translate }}</th>
              <th class="amount">{{ 'NONPROFIT.COL.discount' | translate }}</th>
              <th class="amount">{{ 'NONPROFIT.COL.final' | translate }}</th>
              <th>{{ 'NONPROFIT.COL.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of previewTable.data; track row.member_id) {
              <tr>
                <td>{{ row.member_name }}</td>
                <td>{{ row.membership_type }}</td>
                <td>
                  @if (row.family_id) {
                    <nz-tag nzColor="blue">{{
                      'NONPROFIT.WIZARD.HOUSEHOLD_POSITION'
                        | translate: { position: row.position ?? 1 }
                    }}</nz-tag>
                  }
                </td>
                <td class="amount">{{ row.base_amount | money: currency() }}</td>
                <td class="amount">
                  @if (hasDiscount(row)) {
                    <nz-tag nzColor="green"
                      >-{{ row.discount_percentage }}% ·
                      {{ row.discount_amount | money: currency() }}</nz-tag
                    >
                  }
                </td>
                <td class="amount">{{ row.final_amount | money: currency() }}</td>
                <td>
                  @if (row.status === 'waived') {
                    <nz-tag>{{ 'NONPROFIT.WAIVE.' + row.waive_reason | translate }}</nz-tag>
                  } @else {
                    <nz-tag nzColor="processing">{{
                      'NONPROFIT.WIZARD.TO_BILL' | translate
                    }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <div class="actions">
          <button nz-button (click)="step.set(0)">{{ 'NONPROFIT.WIZARD.BACK' | translate }}</button>
          <button
            nz-button
            nzType="primary"
            [disabled]="payingCount() === 0 || busy()"
            [nzLoading]="busy()"
            (click)="run()"
          >
            {{ 'NONPROFIT.WIZARD.RUN' | translate }}
          </button>
        </div>
      </nz-card>
    }

    @if (step() === 2) {
      <nz-card>
        @if (summary(); as s) {
          <nz-progress [nzPercent]="s.progress_percent" [nzStatus]="progressStatus(s.campaign)" />
          <div class="summary-line">
            <nz-statistic
              [nzValue]="s.campaign.generated_invoices_count"
              [nzTitle]="'NONPROFIT.WIZARD.GENERATED' | translate"
            />
            <nz-statistic
              [nzValue]="s.campaign.total_billed_amount | money: currency()"
              [nzTitle]="'NONPROFIT.WIZARD.BILLED' | translate"
            />
            <nz-statistic
              [nzValue]="s.campaign.total_collected_amount | money: currency()"
              [nzTitle]="'NONPROFIT.WIZARD.COLLECTED' | translate"
            />
            <nz-statistic
              [nzValue]="s.collection_rate + '%'"
              [nzTitle]="'NONPROFIT.WIZARD.COLLECTION_RATE' | translate"
            />
          </div>
          <nz-tag [nzColor]="statusColor(s.campaign)">{{
            'NONPROFIT.STATUS.' + s.campaign.status | translate
          }}</nz-tag>
          @if (failedCount() > 0) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'NONPROFIT.WIZARD.SOME_FAILED' | translate: { count: failedCount() }"
            />
            <button nz-button (click)="retry()" [disabled]="busy()">
              {{ 'NONPROFIT.WIZARD.RETRY' | translate }}
            </button>
          }
          @if (finished()) {
            <button nz-button nzType="primary" [disabled]="busy()" (click)="downloadAll()">
              {{ 'NONPROFIT.WIZARD.DOWNLOAD_NOTICES' | translate }}
            </button>
          }
        }
        <nz-table #itemsTable [nzData]="items()" nzSize="small" [nzPageSize]="20">
          <thead>
            <tr>
              <th>{{ 'NONPROFIT.COL.member' | translate }}</th>
              <th class="amount">{{ 'NONPROFIT.COL.final' | translate }}</th>
              <th>{{ 'NONPROFIT.COL.channel' | translate }}</th>
              <th>{{ 'NONPROFIT.COL.status' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (item of itemsTable.data; track item.id) {
              <tr>
                <td>{{ item.member_name }}</td>
                <td class="amount">{{ item.final_amount | money: currency() }}</td>
                <td>{{ 'NONPROFIT.CHANNEL.' + item.payment_channel | translate }}</td>
                <td>
                  <nz-tag [nzColor]="itemColor(item)">{{
                    'NONPROFIT.ITEM.' + item.status | translate
                  }}</nz-tag>
                  @if (item.failure_reason) {
                    <small>{{ item.failure_reason }}</small>
                  }
                </td>
                <td>
                  @if (item.status === 'invoiced') {
                    <button nz-button nzSize="small" (click)="downloadOne(item)">
                      {{ 'NONPROFIT.WIZARD.NOTICE' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .wizard-steps {
      margin-bottom: var(--space-4);
    }

    .summary-line {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-6);
      margin-bottom: var(--space-4);
    }

    .actions {
      display: flex;
      justify-content: space-between;
      margin-top: var(--space-4);
    }

    .amount {
      text-align: right;
    }
  `,
})
export class FeeCampaignWizardComponent implements OnInit {
  private readonly api = inject(NonProfitApiService);
  private readonly catalogs = inject(AssociationsExtraApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);
  private poll?: Subscription;

  protected readonly step = signal(0);
  protected readonly busy = signal(false);
  protected readonly jurisdiction = signal<NonProfitJurisdiction>('IT');
  protected readonly currency = signal('EUR');
  protected readonly membershipTypes = signal<MembershipTypeOption[]>([]);
  protected readonly preview = signal<FeeCampaignPreviewRow[]>([]);
  protected readonly previewTotal = signal('0.00');
  protected readonly campaign = signal<FeeCampaign | null>(null);
  protected readonly summary = signal<FeeCampaignSummary | null>(null);
  protected readonly items = signal<FeeCampaignItemRow[]>([]);

  protected readonly channels = computed<readonly FeeChannel[]>(
    () => FEE_CHANNELS[this.jurisdiction()],
  );
  protected readonly payingCount = computed(
    () => this.preview().filter((row) => row.status === 'pending').length,
  );
  protected readonly waivedCount = computed(
    () => this.preview().filter((row) => row.status === 'waived').length,
  );
  protected readonly failedCount = computed(() => this.summary()?.items_by_status.failed ?? 0);
  protected readonly finished = computed(() => {
    const status = this.summary()?.campaign.status;
    return status === 'completed' || status === 'partially_failed';
  });

  protected readonly form = this.fb.group({
    fiscal_year: this.fb.control(new Date().getFullYear(), [
      Validators.required,
      Validators.min(2000),
      Validators.max(2100),
    ]),
    campaign_name: this.fb.control('', [Validators.required, Validators.maxLength(255)]),
    billing_date: this.fb.control<Date | null>(null, [Validators.required]),
    due_date: this.fb.control<Date | null>(null, [Validators.required]),
    membership_type_ids: this.fb.control<string[]>([]),
    payment_channel: this.fb.control<FeeChannel>('manual', [Validators.required]),
    include_open_amount_donation_slip: this.fb.control(false),
  });

  ngOnInit(): void {
    this.api
      .dashboard(new Date().getFullYear())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => {
        this.jurisdiction.set(response.data.jurisdiction);
        this.currency.set(response.data.currency);
        this.form.controls.payment_channel.setValue(FEE_CHANNELS[response.data.jurisdiction][0]);
      });

    this.catalogs
      .listCatalog('membership-types', { per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) =>
        this.membershipTypes.set(
          response.data.map((type) => ({
            id: type.id,
            name: String(type['name'] ?? type['code'] ?? type.id),
          })),
        ),
      );
  }

  protected hasDiscount(row: FeeCampaignPreviewRow): boolean {
    return Number(row.discount_amount) > 0;
  }

  protected loadPreview(): void {
    const value = this.form.getRawValue();

    if (this.form.invalid || !value.billing_date || !value.due_date) {
      return;
    }

    if (value.due_date.getTime() < value.billing_date.getTime()) {
      this.form.controls.due_date.setErrors({ afterBilling: true });
      return;
    }

    this.busy.set(true);
    this.api
      .previewFeeCampaign({
        fiscal_year: value.fiscal_year,
        due_date: toIsoDate(value.due_date),
        membership_type_ids: value.membership_type_ids,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.preview.set(response.data);
          this.previewTotal.set(response.meta.total);
          this.step.set(1);
          this.busy.set(false);
        },
        error: () => this.fail('NONPROFIT.WIZARD.PREVIEW_ERROR'),
      });
  }

  protected run(): void {
    const value = this.form.getRawValue();

    if (!value.billing_date || !value.due_date) {
      return;
    }

    const payload: FeeCampaignRequest = {
      fiscal_year: value.fiscal_year,
      campaign_name: value.campaign_name,
      billing_date: toIsoDate(value.billing_date),
      due_date: toIsoDate(value.due_date),
      membership_type_ids: value.membership_type_ids,
      payment_channel: value.payment_channel,
      include_open_amount_donation_slip:
        this.jurisdiction() === 'CH' && value.include_open_amount_donation_slip,
    };

    this.busy.set(true);
    this.api
      .createFeeCampaign(payload)
      .pipe(
        switchMap((created) => {
          this.campaign.set(created.data);
          return this.api.startFeeCampaign(created.data.id);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (started) => {
          this.campaign.set(started.data);
          this.step.set(2);
          this.busy.set(false);
          this.refresh();
        },
        error: () => this.fail('NONPROFIT.WIZARD.RUN_ERROR'),
      });
  }

  protected retry(): void {
    const campaign = this.campaign();

    if (!campaign) {
      return;
    }

    this.busy.set(true);
    this.api
      .retryFeeCampaign(campaign.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.refresh();
        },
        error: () => this.fail('NONPROFIT.WIZARD.RUN_ERROR'),
      });
  }

  protected downloadAll(): void {
    const campaign = this.campaign();

    if (campaign) {
      this.api
        .downloadFeeNotices(campaign.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (blob) => downloadBlob(blob, `fee-notices-${campaign.fiscal_year}.pdf`),
          error: () => this.message.error(this.i18n.instant('NONPROFIT.WIZARD.NOTICES_ERROR')),
        });
    }
  }

  protected downloadOne(item: FeeCampaignItemRow): void {
    const campaign = this.campaign();

    if (campaign) {
      this.api
        .downloadFeeNotice(campaign.id, item.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (blob) => downloadBlob(blob, `fee-notice-${item.id}.pdf`),
          error: () => this.message.error(this.i18n.instant('NONPROFIT.WIZARD.NOTICES_ERROR')),
        });
    }
  }

  protected progressStatus(campaign: FeeCampaign): 'active' | 'success' | 'exception' | 'normal' {
    if (isFeeCampaignRunning(campaign.status)) {
      return 'active';
    }
    return campaign.status === 'partially_failed' ? 'exception' : 'success';
  }

  protected statusColor(campaign: FeeCampaign): string {
    return {
      draft: 'default',
      processing: 'processing',
      completed: 'success',
      partially_failed: 'warning',
    }[campaign.status];
  }

  protected itemColor(item: FeeCampaignItemRow): string {
    return {
      pending: 'default',
      invoiced: 'processing',
      paid: 'success',
      waived: 'default',
      failed: 'error',
    }[item.status];
  }

  /** Reads the campaign and its items, and keeps reading them every few seconds while the queue is still charging members. */
  private refresh(): void {
    const campaign = this.campaign();

    if (!campaign) {
      return;
    }

    this.poll?.unsubscribe();
    this.poll = timer(0, FEE_CAMPAIGN_POLL_SECONDS * 1000)
      .pipe(
        switchMap(() =>
          forkJoin({
            summary: this.api.feeCampaign(campaign.id),
            items: this.api.feeCampaignItems(campaign.id),
          }),
        ),
        tap(({ summary, items }) => {
          this.summary.set(summary.data);
          this.campaign.set(summary.data.campaign);
          this.items.set(items.data.items);
        }),
        takeWhile(({ summary }) => isFeeCampaignRunning(summary.data.campaign.status), true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  private fail(key: string): void {
    this.busy.set(false);
    this.message.error(this.i18n.instant(key));
  }
}
