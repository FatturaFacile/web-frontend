import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { apiErrorText } from '../cycle/shared/sales-api-helpers';
import { SalesWorkspaceApiService } from './sales-workspace-api.service';
import { percentOf, validateCallOffQuantity } from './sales-workspace.logic';
import { BlanketAgreement, DataEnvelope } from './sales-workspace.models';

/** Editable terms of a draft agreement. */
interface AgreementTerms {
  valid_from: string;
  valid_to: string;
  currency_code: string;
  pricing_lock_mode: BlanketAgreement['pricing_lock_mode'];
  over_release_tolerance_percent: number;
  payment_terms: string;
  incoterms: string;
  notes: string;
}

type AgreementAction = 'activate' | 'suspend' | 'close' | 'renew';

const STATUS_COLORS: Readonly<Record<string, string>> = {
  draft: 'default',
  active: 'green',
  suspended: 'orange',
  exhausted: 'purple',
  expired: 'volcano',
  closed: 'default',
};

/** Blanket agreements: consumption gauges, validity countdown, life cycle actions and the call-off wizard. */
@Component({
  selector: 'app-blanket-agreements',
  imports: [
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'SWK.BA.TITLE' | translate"
      [subtitle]="'SWK.BA.SUBTITLE' | translate"
    />

    <nz-card>
      <div class="toolbar">
        <nz-select
          class="filter"
          nzAllowClear
          [nzPlaceHolder]="'SWK.BA.ALL_STATUSES' | translate"
          [ngModel]="status()"
          (ngModelChange)="setStatus($event)"
        >
          @for (s of statuses; track s) {
            <nz-option
              [nzValue]="s"
              [nzLabel]="'SWK.BA.STATUS.' + s.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
      </div>

      <nz-table
        #table
        nzSize="small"
        [nzData]="agreements()"
        [nzLoading]="loading()"
        [nzShowPagination]="false"
      >
        <thead>
          <tr>
            <th>{{ 'SWK.COL.NUMBER' | translate }}</th>
            <th>{{ 'SWK.COL.CUSTOMER' | translate }}</th>
            <th>{{ 'SWK.COL.STATUS' | translate }}</th>
            <th>{{ 'SWK.BA.VALIDITY' | translate }}</th>
            <th>{{ 'SWK.BA.CALLED_OFF' | translate }}</th>
            <th class="num">{{ 'SWK.BA.REMAINING' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (a of table.data; track a.id) {
            <tr>
              <td>
                <code>{{ a.agreement_number }}</code>
              </td>
              <td>{{ a.customer_name ?? a.contact_id }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(a.status)">{{
                  'SWK.BA.STATUS.' + a.status.toUpperCase() | translate
                }}</nz-tag>
              </td>
              <td>
                {{ a.valid_from }} → {{ a.valid_to }}
                @if (a.status === 'active') {
                  <div class="hint">
                    {{ 'SWK.BA.DAYS_LEFT' | translate }}: {{ a.days_to_expiry }}
                  </div>
                }
              </td>
              <td class="gauge">
                <nz-progress nzSize="small" [nzPercent]="percent(a.called_off_percentage)" />
              </td>
              <td class="num">{{ a.remaining_amount | number: '1.2-2' }} {{ a.currency_code }}</td>
              <td class="row-actions">
                @if (a.status === 'draft') {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'edit-' + a.id"
                    (click)="openTerms(a)"
                  >
                    {{ 'RES.ACTION.EDIT' | translate }}
                  </button>
                }
                @if (a.status === 'draft' || a.status === 'suspended') {
                  <button nz-button nzSize="small" type="button" (click)="act(a, 'activate')">
                    {{ 'SWK.BA.ACTIVATE' | translate }}
                  </button>
                }
                @if (a.status === 'active') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    (click)="openCallOff(a)"
                  >
                    {{ 'SWK.BA.CALL_OFF' | translate }}
                  </button>
                  <button nz-button nzSize="small" type="button" (click)="act(a, 'suspend')">
                    {{ 'SWK.BA.SUSPEND' | translate }}
                  </button>
                }
                @if (a.status === 'active' || a.status === 'exhausted' || a.status === 'expired') {
                  <button nz-button nzSize="small" type="button" (click)="act(a, 'renew')">
                    {{ 'SWK.BA.RENEW' | translate }}
                  </button>
                }
                @if (a.status !== 'closed') {
                  <button nz-button nzSize="small" nzDanger type="button" (click)="act(a, 'close')">
                    {{ 'SWK.BA.CLOSE' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-modal
      [nzVisible]="callOffTarget() !== null"
      [nzTitle]="'SWK.BA.CALL_OFF' | translate"
      [nzOkText]="'SWK.BA.CALL_OFF' | translate"
      [nzOkDisabled]="!callOffValid()"
      [nzOkLoading]="working()"
      nzWidth="720"
      (nzOnOk)="submitCallOff()"
      (nzOnCancel)="callOffTarget.set(null)"
    >
      <ng-container *nzModalContent>
        @if (callOffTarget(); as target) {
          <nz-table nzSize="small" [nzData]="target.lines ?? []" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'SWK.COL.PRODUCT' | translate }}</th>
                <th class="num">{{ 'SWK.BA.REMAINING' | translate }}</th>
                <th>{{ 'SWK.BA.RELEASE_QTY' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (line of target.lines ?? []; track line.id) {
                <tr>
                  <td>{{ line.description }}</td>
                  <td class="num">{{ line.remaining_quantity | number: '1.0-4' }}</td>
                  <td>
                    <nz-input-number
                      [nzMin]="0"
                      [ngModel]="releaseQty()[line.id] ?? 0"
                      (ngModelChange)="setRelease(line.id, $event)"
                      [attr.aria-label]="'SWK.BA.RELEASE_QTY' | translate"
                    />
                  </td>
                  <td>
                    @if (lineCheck(line.id) === 'exceeds_balance') {
                      <nz-tag nzColor="red">{{ 'SWK.BA.EXCEEDS' | translate }}</nz-tag>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="terms() !== null"
      [nzTitle]="termsTarget()?.agreement_number"
      [nzOkText]="'RES.ACTION.SAVE' | translate"
      [nzCancelText]="'RES.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!termsValid()"
      [nzOkLoading]="working()"
      nzWidth="640"
      (nzOnOk)="submitTerms()"
      (nzOnCancel)="terms.set(null)"
    >
      <ng-container *nzModalContent>
        @if (terms(); as current) {
          <div class="terms">
            <label for="ba-valid-from">
              <span>{{ 'RES.F.valid_from' | translate }}</span>
              <input
                id="ba-valid-from"
                nz-input
                type="date"
                [ngModel]="current.valid_from"
                (ngModelChange)="patchTerms({ valid_from: $event })"
              />
            </label>
            <label for="ba-valid-to">
              <span>{{ 'RES.F.valid_to' | translate }}</span>
              <input
                id="ba-valid-to"
                nz-input
                type="date"
                [min]="current.valid_from"
                [ngModel]="current.valid_to"
                (ngModelChange)="patchTerms({ valid_to: $event })"
              />
            </label>
            <label for="ba-currency">
              <span>{{ 'RES.F.currency' | translate }}</span>
              <input
                id="ba-currency"
                nz-input
                maxlength="3"
                [ngModel]="current.currency_code"
                (ngModelChange)="patchTerms({ currency_code: $event.toUpperCase() })"
              />
            </label>
            <label for="ba-tolerance">
              <span>{{ 'RES.F.tolerance_percent' | translate }}</span>
              <nz-input-number
                nzId="ba-tolerance"
                [nzMin]="0"
                [nzMax]="100"
                [ngModel]="current.over_release_tolerance_percent"
                (ngModelChange)="patchTerms({ over_release_tolerance_percent: $event ?? 0 })"
              />
            </label>
            <label class="wide" for="ba-lock">
              <span>{{ 'RES.F.pricing_lock_mode' | translate }}</span>
              <nz-select
                nzId="ba-lock"
                [ngModel]="current.pricing_lock_mode"
                (ngModelChange)="patchTerms({ pricing_lock_mode: $event })"
              >
                @for (mode of lockModes; track mode) {
                  <nz-option [nzValue]="mode" [nzLabel]="'RES.V.' + mode | translate"></nz-option>
                }
              </nz-select>
            </label>
            <label for="ba-payment">
              <span>{{ 'RES.F.payment_terms' | translate }}</span>
              <input
                id="ba-payment"
                nz-input
                maxlength="100"
                [ngModel]="current.payment_terms"
                (ngModelChange)="patchTerms({ payment_terms: $event })"
              />
            </label>
            <label for="ba-incoterms">
              <span>{{ 'RES.F.incoterms' | translate }}</span>
              <input
                id="ba-incoterms"
                nz-input
                maxlength="20"
                [ngModel]="current.incoterms"
                (ngModelChange)="patchTerms({ incoterms: $event })"
              />
            </label>
            <label class="wide" for="ba-notes">
              <span>{{ 'RES.F.notes' | translate }}</span>
              <textarea
                id="ba-notes"
                nz-input
                rows="3"
                [ngModel]="current.notes"
                (ngModelChange)="patchTerms({ notes: $event })"
              ></textarea>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      margin-bottom: 12px;
    }
    .filter {
      min-width: 220px;
    }
    .num {
      text-align: right;
      white-space: nowrap;
    }
    .gauge {
      min-width: 140px;
    }
    .hint {
      font-size: 12px;
      opacity: 0.75;
    }
    .terms {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .terms label {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .terms .wide {
      grid-column: 1 / -1;
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
  `,
})
export class BlanketAgreementsComponent {
  private readonly api = inject(SalesWorkspaceApiService);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = ['draft', 'active', 'suspended', 'exhausted', 'expired', 'closed'];
  protected readonly agreements = signal<BlanketAgreement[]>([]);
  protected readonly loading = signal(false);
  protected readonly working = signal(false);
  protected readonly status = signal<string | null>(null);
  protected readonly callOffTarget = signal<BlanketAgreement | null>(null);
  protected readonly releaseQty = signal<Record<string, number>>({});

  protected readonly lockModes: readonly BlanketAgreement['pricing_lock_mode'][] = [
    'fixed_contract_price',
    'spot_price_with_discount',
  ];
  protected readonly termsTarget = signal<BlanketAgreement | null>(null);
  protected readonly terms = signal<AgreementTerms | null>(null);
  protected readonly termsValid = computed(() => {
    const terms = this.terms();
    return (
      terms !== null &&
      terms.valid_from !== '' &&
      terms.valid_to >= terms.valid_from &&
      terms.currency_code.trim().length === 3
    );
  });

  protected readonly callOffValid = computed(() => {
    const target = this.callOffTarget();
    if (!target) {
      return false;
    }
    const entered = (target.lines ?? []).filter((line) => (this.releaseQty()[line.id] ?? 0) > 0);
    return entered.length > 0 && entered.every((line) => this.lineCheck(line.id) === 'ok');
  });

  constructor() {
    this.load();
  }

  protected statusColor(status: string): string {
    return STATUS_COLORS[status] ?? 'default';
  }

  protected percent(value: string): number {
    return Math.round(percentOf(value));
  }

  protected setStatus(status: string | null): void {
    this.status.set(status);
    this.load();
  }

  protected openTerms(agreement: BlanketAgreement): void {
    this.termsTarget.set(agreement);
    this.terms.set({
      valid_from: agreement.valid_from.slice(0, 10),
      valid_to: agreement.valid_to.slice(0, 10),
      currency_code: agreement.currency_code,
      pricing_lock_mode: agreement.pricing_lock_mode,
      over_release_tolerance_percent: Number(agreement.over_release_tolerance_percent),
      payment_terms: agreement.payment_terms ?? '',
      incoterms: agreement.incoterms ?? '',
      notes: agreement.notes ?? '',
    });
  }

  protected patchTerms(change: Partial<AgreementTerms>): void {
    this.terms.update((current) => (current ? { ...current, ...change } : null));
  }

  protected submitTerms(): void {
    const target = this.termsTarget();
    const terms = this.terms();
    if (!target || !terms || !this.termsValid()) {
      return;
    }
    this.working.set(true);
    this.api
      .updateAgreement(target.id, {
        ...terms,
        payment_terms: terms.payment_terms.trim() || null,
        incoterms: terms.incoterms.trim() || null,
        notes: terms.notes.trim() || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.working.set(false);
          this.terms.set(null);
          this.load();
        },
        error: (err: unknown) => this.fail(err),
      });
  }

  protected openCallOff(agreement: BlanketAgreement): void {
    this.api
      .getAgreement(agreement.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.releaseQty.set({});
        this.callOffTarget.set(res.data);
      });
  }

  protected setRelease(lineId: string, value: number | null): void {
    this.releaseQty.update((current) => ({ ...current, [lineId]: value ?? 0 }));
  }

  /** Validation of the quantity entered for a line against the contract balance and tolerance. */
  protected lineCheck(lineId: string) {
    const target = this.callOffTarget();
    const line = target?.lines?.find((l) => l.id === lineId);
    const quantity = this.releaseQty()[lineId] ?? 0;
    if (!target || !line || quantity <= 0) {
      return 'invalid' as const;
    }
    return validateCallOffQuantity(line, quantity, Number(target.over_release_tolerance_percent));
  }

  protected submitCallOff(): void {
    const target = this.callOffTarget();
    if (!target || !this.callOffValid()) {
      return;
    }
    const lines = Object.entries(this.releaseQty())
      .filter(([, quantity]) => quantity > 0)
      .map(([blanket_agreement_line_id, quantity]) => ({ blanket_agreement_line_id, quantity }));
    this.working.set(true);
    this.api
      .callOff(target.id, { lines })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.working.set(false);
          this.callOffTarget.set(null);
          this.message.success(this.i18n.translate('SWK.BA.CALL_OFF_CREATED'));
          void this.router.navigate(['/sales/workspace/orders', res.data.id]);
        },
        error: (err: unknown) => this.fail(err),
      });
  }

  protected act(agreement: BlanketAgreement, action: AgreementAction): void {
    this.working.set(true);
    const calls: Record<AgreementAction, () => Observable<DataEnvelope<BlanketAgreement>>> = {
      activate: () => this.api.activateAgreement(agreement.id),
      suspend: () => this.api.suspendAgreement(agreement.id),
      close: () => this.api.closeAgreement(agreement.id),
      renew: () => this.api.renewAgreement(agreement.id),
    };
    calls[action]()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.working.set(false);
          this.load();
        },
        error: (err: unknown) => this.fail(err),
      });
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .listAgreements({
        ...(this.status() ? { status: this.status() as string } : {}),
        per_page: 50,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.agreements.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.agreements.set([]);
          this.loading.set(false);
        },
      });
  }

  private fail(err: unknown): void {
    this.working.set(false);
    this.message.error(apiErrorText(err) || this.i18n.translate('SWK.MSG.ERROR'));
  }
}
