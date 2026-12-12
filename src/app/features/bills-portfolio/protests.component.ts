import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BP_DOSSIER_KINDS,
  BP_RECOVERY_STATUSES,
  BpDossier,
  BpDossierKind,
  BpReturnPayload,
  BpRecoveryStatus,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import {
  blankToNull,
  kindColor,
  kindsFor,
  recoveryColor,
  todayParam,
  toNumber,
} from './bills-portfolio.util';
import { ProtestsStore } from './protests.store';

/**
 * Recalls, unpaid returns and protests (Mod 229). The guided drawer picks the effect and the kind of case, previews the Prima Nota, the reopened
 * installments and the credit block, then registers it; the protest fees stay outside VAT (Art. 15 DPR 633/72) and are recharged to the customer.
 */
@Component({
  selector: 'app-bp-protests',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [ProtestsStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BILLS_PORTFOLIO_PROTESTS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    @if (store.summary(); as summary) {
      <div class="kpis" data-test="summary">
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'portfolio.protests.open' | translate"
            [nzValue]="summary.open_cases"
          ></nz-statistic>
        </nz-card>
        @for (kind of kinds; track kind) {
          <nz-card nzSize="small" [attr.data-kind]="kind">
            <nz-statistic
              [nzTitle]="'portfolio.dossierKind.' + kind | translate"
              [nzValue]="summary.by_kind[kind].amount | money: 'EUR'"
            ></nz-statistic>
            <small
              >{{ summary.by_kind[kind].count }} {{ 'portfolio.protests.cases' | translate }}</small
            >
          </nz-card>
        }
      </div>
    }

    <div class="toolbar">
      <label class="field" for="bpp-kind">
        <span>{{ 'portfolio.field.kind' | translate }}</span>
        <nz-select
          nzId="bpp-kind"
          nzAllowClear
          [ngModel]="store.filters().kind ?? null"
          (ngModelChange)="store.setFilters({ kind: $event })"
        >
          @for (value of kinds; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'portfolio.dossierKind.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="bpp-recovery">
        <span>{{ 'portfolio.field.recovery' | translate }}</span>
        <nz-select
          nzId="bpp-recovery"
          nzAllowClear
          [ngModel]="store.filters().recovery_status ?? null"
          (ngModelChange)="store.setFilters({ recovery_status: $event })"
        >
          @for (value of recoveries; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'portfolio.recovery.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <div class="buttons">
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-case"
          (click)="openCase(null)"
        >
          {{ 'portfolio.action.newCase' | translate }}
        </button>
      </div>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dossiers().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'portfolio.protests.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          [nzData]="store.dossiers()"
          nzSize="small"
          [nzFrontPagination]="false"
          [nzTotal]="store.total()"
          [nzPageIndex]="store.page()"
          [nzPageSize]="store.pageSize()"
          (nzPageIndexChange)="store.setPage($event, store.pageSize())"
          (nzPageSizeChange)="store.setPage(1, $event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'portfolio.field.caseNumber' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.kind' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.protocol' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.customer' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.eventDate' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.nominal' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.recharged' | translate }}</th>
              <th scope="col">{{ 'portfolio.field.recovery' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr [attr.data-dossier]="row.id">
                <td>{{ row.case_number }}</td>
                <td>
                  <nz-tag [nzColor]="kindColor(row.kind)">{{
                    'portfolio.dossierKind.' + row.kind | translate
                  }}</nz-tag>
                </td>
                <td>{{ row.effect?.protocol_number }}</td>
                <td>{{ row.customer_name }}</td>
                <td>{{ row.event_date }}</td>
                <td>{{ row.nominal_amount | money: 'EUR' }}</td>
                <td>{{ row.total_recharged_amount | money: 'EUR' }}</td>
                <td>
                  <nz-tag [nzColor]="recoveryColor(row.recovery_status)">{{
                    'portfolio.recovery.' + row.recovery_status | translate
                  }}</nz-tag>
                </td>
                <td>
                  <a
                    role="button"
                    tabindex="0"
                    (click)="openManage(row)"
                    (keydown.enter)="openManage(row)"
                    >{{ 'portfolio.action.manage' | translate }}</a
                  >
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <!-- New case -->
    <nz-drawer
      [nzVisible]="caseOpen()"
      [nzWidth]="820"
      [nzTitle]="'portfolio.protests.newTitle' | translate"
      (nzOnClose)="closeCase()"
    >
      <ng-container *nzDrawerContent>
        <form [formGroup]="form" class="grid" (submit)="$event.preventDefault()">
          <label class="field wide" for="bpp-effect">
            <span>{{ 'portfolio.field.effect' | translate }}</span>
            <nz-select nzId="bpp-effect" nzShowSearch formControlName="effect_id">
              @for (candidate of store.candidates(); track candidate.id) {
                <nz-option
                  [nzValue]="candidate.id"
                  [nzLabel]="
                    candidate.protocol_number +
                    ' · ' +
                    candidate.effect_number +
                    ' · ' +
                    candidate.amount +
                    ' ' +
                    candidate.currency
                  "
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bpp-c-kind">
            <span>{{ 'portfolio.field.kind' | translate }}</span>
            <nz-select nzId="bpp-c-kind" formControlName="kind">
              @for (value of availableKinds(); track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'portfolio.dossierKind.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bpp-c-date">
            <span>{{ 'portfolio.field.eventDate' | translate }}</span>
            <input id="bpp-c-date" nz-input type="date" formControlName="event_date" />
          </label>
          <label class="field" for="bpp-c-reason">
            <span>{{ 'portfolio.field.reasonCode' | translate }}</span>
            <input id="bpp-c-reason" nz-input formControlName="reason_code" />
          </label>
          <label class="field" for="bpp-c-notary">
            <span>{{ 'portfolio.field.notary' | translate }}</span>
            <input id="bpp-c-notary" nz-input formControlName="notary_name" />
          </label>
          <label class="field" for="bpp-c-bank-fees">
            <span>{{ 'portfolio.field.bankFees' | translate }}</span>
            <nz-input-number
              nzId="bpp-c-bank-fees"
              formControlName="bank_fees_amount"
              [nzMin]="0"
              [nzStep]="0.5"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <label class="field" for="bpp-c-protest-fees">
            <span>{{ 'portfolio.field.protestFees' | translate }}</span>
            <nz-input-number
              nzId="bpp-c-protest-fees"
              formControlName="protest_fees_amount"
              [nzMin]="0"
              [nzStep]="0.5"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <label class="field" for="bpp-c-interest">
            <span>{{ 'portfolio.field.defaultInterest' | translate }}</span>
            <nz-input-number
              nzId="bpp-c-interest"
              formControlName="default_interest_amount"
              [nzMin]="0"
              [nzStep]="0.5"
              [nzPrecision]="2"
            ></nz-input-number>
          </label>
          <label class="field" for="bpp-c-bank">
            <span>{{ 'portfolio.field.bank' | translate }}</span>
            <nz-select nzId="bpp-c-bank" nzAllowClear formControlName="bank_account_id">
              @for (bank of store.banks(); track bank.id) {
                <nz-option
                  [nzValue]="bank.id"
                  [nzLabel]="bank.bank_name + ' · ' + bank.iban"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide" for="bpp-c-reason-text">
            <span>{{ 'portfolio.field.reason' | translate }}</span>
            <textarea id="bpp-c-reason-text" nz-input rows="2" formControlName="reason"></textarea>
          </label>
        </form>

        @if (store.preview(); as preview) {
          <div class="figures" data-test="preview">
            <div>
              {{ 'portfolio.field.nominal' | translate }}:
              <strong>{{ preview.nominal_amount | money: 'EUR' }}</strong>
            </div>
            <div>
              {{ 'portfolio.field.recharged' | translate }}:
              <strong>{{ preview.total_recharged_amount | money: 'EUR' }}</strong>
            </div>
            @if (preview.fees_vat_exempt) {
              <small>{{ 'portfolio.protests.feesOutsideVat' | translate }}</small>
            }
            <div>
              {{ 'portfolio.protests.reopened' | translate }}:
              {{ preview.reopened_receivable_amount | money: 'EUR' }} ({{
                preview.reopened_installments.length
              }})
            </div>
            @if (toNumber(preview.castelletto_released_amount) > 0) {
              <div>
                {{ 'portfolio.protests.castellettoReleased' | translate }}:
                {{ preview.castelletto_released_amount | money: 'EUR' }}
              </div>
            }
            @if (preview.supplier_items_reopened) {
              <div>{{ 'portfolio.protests.supplierReopened' | translate }}</div>
            }
            @if (preview.credit_block) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'portfolio.protests.creditBlock' | translate"
              ></nz-alert>
            }
            <nz-table
              #lines
              [nzData]="preview.accounting.lines"
              nzSize="small"
              [nzFrontPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'portfolio.field.account' | translate }}</th>
                  <th scope="col">{{ 'portfolio.field.debit' | translate }}</th>
                  <th scope="col">{{ 'portfolio.field.credit' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of lines.data; track $index) {
                  <tr>
                    <td>{{ line.account_code }} {{ line.account_name }}</td>
                    <td>{{ line.debit_amount | money: 'EUR' }}</td>
                    <td>{{ line.credit_amount | money: 'EUR' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <small
              >{{ preview.accounting.total_debit | money: 'EUR' }} =
              {{ preview.accounting.total_credit | money: 'EUR' }}</small
            >
          </div>
        }

        <div class="actions">
          <button
            nz-button
            type="button"
            data-test="preview-case"
            [disabled]="form.invalid"
            [nzLoading]="store.saving()"
            (click)="preview()"
          >
            {{ 'portfolio.action.preview' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            nzDanger
            type="button"
            data-test="register-case"
            [disabled]="form.invalid || store.preview() === null"
            [nzLoading]="store.saving()"
            nz-popconfirm
            [nzPopconfirmTitle]="'portfolio.protests.confirmRegister' | translate"
            (nzOnConfirm)="register()"
          >
            {{ 'portfolio.action.registerCase' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>

    <!-- Manage -->
    <nz-drawer
      [nzVisible]="managed() !== null"
      [nzWidth]="520"
      [nzTitle]="managed()?.case_number ?? ''"
      (nzOnClose)="managed.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (managed(); as dossier) {
          <p>
            <nz-tag [nzColor]="kindColor(dossier.kind)">{{
              'portfolio.dossierKind.' + dossier.kind | translate
            }}</nz-tag>
            {{ dossier.effect?.protocol_number }} · {{ dossier.event_date }}
          </p>
          <div class="figures">
            <div>
              {{ 'portfolio.field.nominal' | translate }}:
              {{ dossier.nominal_amount | money: 'EUR' }}
            </div>
            <div>
              {{ 'portfolio.field.bankFees' | translate }}:
              {{ dossier.bank_fees_amount | money: 'EUR' }}
            </div>
            <div>
              {{ 'portfolio.field.protestFees' | translate }}:
              {{ dossier.protest_fees_amount | money: 'EUR' }}
            </div>
            <div>
              {{ 'portfolio.field.defaultInterest' | translate }}:
              {{ dossier.default_interest_amount | money: 'EUR' }}
            </div>
            <div>
              {{ 'portfolio.field.recharged' | translate }}:
              <strong>{{ dossier.total_recharged_amount | money: 'EUR' }}</strong>
            </div>
            @if (dossier.credit_block_applied) {
              <nz-tag nzColor="red">{{ 'portfolio.protests.creditBlocked' | translate }}</nz-tag>
            }
          </div>
          <label class="field" for="bpp-m-recovery">
            <span>{{ 'portfolio.field.recovery' | translate }}</span>
            <nz-select nzId="bpp-m-recovery" [(ngModel)]="recoveryChoice">
              @for (value of recoveries; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'portfolio.recovery.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bpp-m-notes">
            <span>{{ 'portfolio.field.notes' | translate }}</span>
            <textarea id="bpp-m-notes" nz-input rows="3" [(ngModel)]="notesText"></textarea>
          </label>
          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="save-recovery"
              [nzLoading]="store.saving()"
              (click)="saveRecovery(dossier)"
            >
              {{ 'portfolio.action.save' | translate }}
            </button>
            <button
              nz-button
              type="button"
              data-test="recharge"
              [nzLoading]="store.saving()"
              (click)="recharge(dossier)"
            >
              {{ 'portfolio.action.recharge' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .buttons {
      margin-left: auto;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 180px;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .figures {
      display: grid;
      gap: 6px;
      padding: 12px;
      margin: 12px 0;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class ProtestsComponent implements OnInit {
  protected readonly store = inject(ProtestsStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly kinds = BP_DOSSIER_KINDS;
  protected readonly recoveries = BP_RECOVERY_STATUSES;
  protected readonly kindColor = kindColor;
  protected readonly recoveryColor = recoveryColor;
  protected readonly toNumber = toNumber;

  protected readonly caseOpen = signal(false);
  protected readonly managed = signal<BpDossier | null>(null);
  protected recoveryChoice: BpRecoveryStatus = 'APERTO';
  protected notesText = '';

  protected readonly form = this.fb.group({
    effect_id: ['', Validators.required],
    kind: ['INSOLUTO' as BpDossierKind, Validators.required],
    event_date: [todayParam(), Validators.required],
    reason_code: [''],
    reason: [''],
    notary_name: [''],
    bank_fees_amount: [0],
    protest_fees_amount: [0],
    default_interest_amount: [0],
    bank_account_id: [null as string | null],
  });

  private readonly effectId = signal('');
  protected readonly availableKinds = computed(() => {
    const effect = this.store.candidates().find((candidate) => candidate.id === this.effectId());
    return effect ? kindsFor(effect) : [...BP_DOSSIER_KINDS];
  });

  constructor() {
    this.form.controls.effect_id.valueChanges.subscribe((id) => {
      this.effectId.set(id);
      const kinds = this.availableKinds();
      if (kinds.length > 0 && !kinds.includes(this.form.controls.kind.value)) {
        this.form.controls.kind.setValue(kinds[0]);
      }
      this.store.clearPreview();
    });
    this.form.valueChanges.subscribe(() => this.store.clearPreview());
  }

  async ngOnInit(): Promise<void> {
    await this.store.init();
    const effectId = this.route.snapshot.queryParamMap.get('effect');
    if (effectId) {
      await this.openCase(effectId);
    }
  }

  protected async openCase(effectId: string | null): Promise<void> {
    await this.store.loadCandidates();
    this.store.clearPreview();
    this.form.reset({
      effect_id: effectId ?? '',
      kind: 'INSOLUTO',
      event_date: todayParam(),
      reason_code: '',
      reason: '',
      notary_name: '',
      bank_fees_amount: 0,
      protest_fees_amount: 0,
      default_interest_amount: 0,
      bank_account_id: null,
    });
    this.effectId.set(effectId ?? '');
    // The reset writes the default kind after the effect was chosen: keep only a kind the effect allows.
    const kinds = this.availableKinds();
    if (kinds.length > 0 && !kinds.includes(this.form.controls.kind.value)) {
      this.form.controls.kind.setValue(kinds[0]);
    }
    this.caseOpen.set(true);
  }

  protected closeCase(): void {
    this.caseOpen.set(false);
    this.store.clearPreview();
  }

  private payload(): BpReturnPayload {
    const value = this.form.getRawValue();
    const protest = value.kind === 'PROTESTATO';
    return {
      kind: value.kind,
      event_date: blankToNull(value.event_date),
      reason_code: blankToNull(value.reason_code),
      reason: blankToNull(value.reason),
      notary_name: protest ? blankToNull(value.notary_name) : null,
      bank_fees_amount: value.kind === 'RICHIAMO' ? 0 : (value.bank_fees_amount ?? 0),
      protest_fees_amount: protest ? (value.protest_fees_amount ?? 0) : 0,
      default_interest_amount: value.kind === 'RICHIAMO' ? 0 : (value.default_interest_amount ?? 0),
      bank_account_id: value.bank_account_id,
    };
  }

  protected async preview(): Promise<void> {
    const outcome = await this.store.previewReturn(
      this.form.controls.effect_id.value,
      this.payload(),
    );
    if (!outcome.ok) {
      reportOutcome(this.message, this.translate, outcome, 'portfolio.message.caseRegistered');
    }
  }

  protected async register(): Promise<void> {
    const outcome = await this.store.registerReturn(
      this.form.controls.effect_id.value,
      this.payload(),
    );
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.caseRegistered')) {
      this.closeCase();
    }
  }

  protected openManage(dossier: BpDossier): void {
    this.recoveryChoice = dossier.recovery_status;
    this.notesText = dossier.notes ?? '';
    this.managed.set(dossier);
  }

  protected async saveRecovery(dossier: BpDossier): Promise<void> {
    const outcome = await this.store.updateRecovery(dossier.id, {
      recovery_status: this.recoveryChoice,
      notes: blankToNull(this.notesText),
    });
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.recoverySaved')) {
      this.managed.set(null);
    }
  }

  protected async recharge(dossier: BpDossier): Promise<void> {
    const outcome = await this.store.recharge(dossier.id);
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.recharged')) {
      this.managed.set(null);
    }
  }
}
