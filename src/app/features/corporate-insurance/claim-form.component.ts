import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  CI_CLAIM_DIRECTIONS,
  CI_COVERED_ASSET_TYPES,
  CI_CURRENCIES,
  CiClaim,
  CiClaimDirection,
  CiClaimPayload,
  CiCoveredAssetType,
  CiCurrency,
  CiPolicy,
  CorporateInsuranceApiService,
} from '@core';
import { TranslatePipe } from '@shared';
import { firstValueFrom, map } from 'rxjs';
import { bindFieldErrors, CiFeedback } from './ci-feedback';
import {
  attempt,
  blankToNull,
  dateOnly,
  enumKey,
  isUuid,
  todayParam,
} from './corporate-insurance.util';

/**
 * Create / edit form of a claim dossier (Mod 225): the policy and the direction (fixed once the dossier exists), the optional covered asset, the
 * dates, the description and location, the authority report, the first damage estimate, the cost center, the internal repair order and the loss adjuster.
 */
@Component({
  selector: 'app-ci-claim-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzDividerModule,
    NzDrawerModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      nzPlacement="right"
      [nzWidth]="780"
      [nzTitle]="
        (claim() ? 'corporate_insurance.action.edit' : 'corporate_insurance.label.claim_form_title')
          | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div nz-row [nzGutter]="12">
            @if (claim() === null) {
              <div nz-col nzXs="24" nzMd="12" class="field">
                <label for="c-policy">{{ 'corporate_insurance.label.policy' | translate }}</label>
                <nz-select
                  nzId="c-policy"
                  nzShowSearch
                  formControlName="policy_id"
                  [nzPlaceHolder]="'corporate_insurance.label.select_placeholder' | translate"
                >
                  @for (policy of policies(); track policy.id) {
                    <nz-option
                      [nzValue]="policy.id"
                      [nzLabel]="policy.policy_number + ' · ' + policy.insurer_name"
                    ></nz-option>
                  }
                </nz-select>
                @if (error('policy_id'); as message) {
                  <small class="err">{{ message }}</small>
                }
              </div>
              <div nz-col nzXs="24" nzMd="12" class="field">
                <label for="c-direction">{{
                  'corporate_insurance.label.direction' | translate
                }}</label>
                <nz-select nzId="c-direction" formControlName="direction">
                  @for (direction of directions; track direction) {
                    <nz-option
                      [nzValue]="direction"
                      [nzLabel]="enumKey('claim_direction', direction) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </div>
            }
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-number">{{
                'corporate_insurance.label.claim_number' | translate
              }}</label>
              <input id="c-number" nz-input formControlName="claim_number" />
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-currency">{{ 'corporate_insurance.label.currency' | translate }}</label>
              <nz-select nzId="c-currency" formControlName="currency">
                @for (currency of currencies; track currency) {
                  <nz-option
                    [nzValue]="currency"
                    [nzLabel]="enumKey('currency', currency) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-asset-type">{{
                'corporate_insurance.label.asset_optional' | translate
              }}</label>
              <nz-select
                nzId="c-asset-type"
                nzAllowClear
                formControlName="asset_type"
                [nzPlaceHolder]="'corporate_insurance.label.asset_type' | translate"
              >
                @for (type of assetTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="enumKey('covered_asset_type', type) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-asset-id">{{ 'corporate_insurance.label.asset' | translate }}</label>
              <input id="c-asset-id" nz-input formControlName="asset_id" />
              @if (assetInvalid()) {
                <small class="err">{{
                  'corporate_insurance.message.validation_error' | translate
                }}</small>
              } @else if (error('asset_id'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-event">{{ 'corporate_insurance.label.event_date' | translate }}</label>
              <input id="c-event" nz-input type="date" formControlName="event_date" [max]="today" />
              @if (error('event_date'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-notified">{{
                'corporate_insurance.label.notified_at' | translate
              }}</label>
              <input
                id="c-notified"
                nz-input
                type="date"
                formControlName="notified_at"
                [max]="today"
              />
              @if (error('notified_at'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" class="field">
              <label for="c-description">{{
                'corporate_insurance.label.description' | translate
              }}</label>
              <textarea
                id="c-description"
                nz-input
                rows="3"
                formControlName="description"
              ></textarea>
              @if (error('description'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" class="field">
              <label for="c-location">{{ 'corporate_insurance.label.location' | translate }}</label>
              <input id="c-location" nz-input formControlName="location" />
            </div>
          </div>

          <nz-divider
            nzOrientation="left"
            [nzText]="'corporate_insurance.label.authority_report' | translate"
          ></nz-divider>
          <div nz-row [nzGutter]="12">
            <div nz-col nzXs="24" nzMd="10" class="field">
              <label for="c-authority">{{
                'corporate_insurance.label.authority' | translate
              }}</label>
              <input id="c-authority" nz-input formControlName="authority" />
            </div>
            <div nz-col nzXs="12" nzMd="7" class="field">
              <label for="c-report-number">{{
                'corporate_insurance.label.report_number' | translate
              }}</label>
              <input id="c-report-number" nz-input formControlName="authority_number" />
            </div>
            <div nz-col nzXs="12" nzMd="7" class="field">
              <label for="c-report-date">{{
                'corporate_insurance.label.report_date' | translate
              }}</label>
              <input id="c-report-date" nz-input type="date" formControlName="authority_date" />
            </div>
          </div>

          <nz-divider nzOrientation="left"></nz-divider>
          <div nz-row [nzGutter]="12">
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-estimate">{{
                'corporate_insurance.label.initial_damage_estimate' | translate
              }}</label>
              <nz-input-number
                nzId="c-estimate"
                formControlName="initial_damage_estimate"
                [nzMin]="0"
                [nzStep]="100"
                [nzPrecision]="2"
              ></nz-input-number>
              @if (error('initial_damage_estimate'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-cost-center">{{
                'corporate_insurance.label.cost_center' | translate
              }}</label>
              <input id="c-cost-center" nz-input formControlName="cost_center_id" />
              @if (costCenterInvalid()) {
                <small class="err">{{
                  'corporate_insurance.message.validation_error' | translate
                }}</small>
              } @else if (error('cost_center_id'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-repair">{{
                'corporate_insurance.label.repair_order_reference' | translate
              }}</label>
              <input id="c-repair" nz-input formControlName="repair_order_reference" />
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="c-adjuster">{{
                'corporate_insurance.label.loss_adjuster' | translate
              }}</label>
              <input id="c-adjuster" nz-input formControlName="loss_adjuster_name" />
            </div>
          </div>

          <div class="actions">
            <button nz-button type="button" (click)="closed.emit()">
              {{ 'corporate_insurance.action.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              [nzLoading]="saving()"
              [disabled]="!canSave()"
            >
              {{ 'corporate_insurance.action.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .field nz-input-number {
      width: 100%;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .err {
      color: #cf1322;
    }
  `,
})
export class ClaimFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CorporateInsuranceApiService);
  private readonly feedback = inject(CiFeedback);

  readonly open = input.required<boolean>();
  /** The dossier to edit; null opens an empty form. */
  readonly claim = input<CiClaim | null>(null);
  /** The active policies a dossier can be opened on. */
  readonly policies = input<CiPolicy[]>([]);
  readonly closed = output<void>();
  readonly saved = output<CiClaim>();

  protected readonly enumKey = enumKey;
  protected readonly directions = CI_CLAIM_DIRECTIONS;
  protected readonly assetTypes = CI_COVERED_ASSET_TYPES;
  protected readonly currencies = CI_CURRENCIES;
  protected readonly today = todayParam();
  protected readonly saving = signal(false);

  protected readonly form = this.fb.group({
    policy_id: this.fb.control('', Validators.required),
    direction: this.fb.control<CiClaimDirection>('ACTIVE_DAMAGE_SUFFERED'),
    claim_number: [''],
    currency: this.fb.control<CiCurrency>('CHF'),
    asset_type: new FormControl<CiCoveredAssetType | null>(null),
    asset_id: [''],
    event_date: ['', Validators.required],
    notified_at: [''],
    description: ['', [Validators.required, Validators.maxLength(4000)]],
    location: [''],
    authority: [''],
    authority_number: [''],
    authority_date: [''],
    initial_damage_estimate: [0, [Validators.required, Validators.min(0)]],
    cost_center_id: [''],
    repair_order_reference: [''],
    loss_adjuster_name: [''],
  });

  private readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    {
      initialValue: this.form.getRawValue(),
    },
  );

  /** A covered asset needs both the type and a UUID. */
  protected readonly assetInvalid = computed(() => {
    const { asset_type: type, asset_id: id } = this.value();
    const identifier = (id ?? '').trim();
    return (type !== null && !isUuid(identifier)) || (type === null && identifier !== '');
  });
  protected readonly costCenterInvalid = computed(() => {
    const id = (this.value().cost_center_id ?? '').trim();
    return id !== '' && !isUuid(id);
  });
  protected readonly datesInvalid = computed(() => {
    const { event_date: event, notified_at: notified } = this.value();
    return Boolean(notified) && Boolean(event) && (notified ?? '') < (event ?? '');
  });
  protected readonly canSave = computed(
    () =>
      this.formValid() &&
      !this.assetInvalid() &&
      !this.costCenterInvalid() &&
      !this.datesInvalid() &&
      !this.saving(),
  );
  private readonly formValid = computed(() => {
    const value = this.value();
    const creating = this.claim() === null;
    return (
      (!creating || (value.policy_id ?? '') !== '') &&
      (value.event_date ?? '') !== '' &&
      (value.description ?? '').trim() !== '' &&
      (value.initial_damage_estimate ?? -1) >= 0
    );
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        const claim = this.claim();
        untracked(() => this.reset(claim));
      }
    });
  }

  protected error(path: string): string | null {
    const server: unknown = this.form.get(path)?.errors?.['server'];
    return typeof server === 'string' ? server : null;
  }

  private reset(claim: CiClaim | null): void {
    this.form.reset();
    if (claim === null) {
      this.form.patchValue({
        direction: 'ACTIVE_DAMAGE_SUFFERED',
        currency: 'CHF',
        initial_damage_estimate: 0,
      });
      return;
    }
    this.form.patchValue({
      policy_id: claim.policy_id,
      direction: claim.direction,
      claim_number: claim.claim_number ?? '',
      currency: claim.currency,
      asset_type: claim.asset_type,
      asset_id: claim.asset_id ?? '',
      event_date: dateOnly(claim.event_date),
      notified_at: dateOnly(claim.notified_at),
      description: claim.description,
      location: claim.location ?? '',
      authority: claim.authority_report.authority ?? '',
      authority_number: claim.authority_report.number ?? '',
      authority_date: dateOnly(claim.authority_report.date),
      initial_damage_estimate: claim.initial_damage_estimate,
      cost_center_id: claim.cost_center_id ?? '',
      repair_order_reference: claim.repair_order_reference ?? '',
      loss_adjuster_name: claim.loss_adjuster_name ?? '',
    });
  }

  protected payload(): CiClaimPayload {
    const raw = this.form.getRawValue();
    const creating = this.claim() === null;
    const authority = {
      authority: blankToNull(raw.authority),
      number: blankToNull(raw.authority_number),
      date: blankToNull(raw.authority_date),
    };
    const hasAuthority = Object.values(authority).some((item) => item !== null);
    return {
      ...(creating ? { policy_id: raw.policy_id, direction: raw.direction } : {}),
      claim_number: blankToNull(raw.claim_number),
      asset_type: raw.asset_type,
      asset_id: raw.asset_type === null ? null : blankToNull(raw.asset_id),
      event_date: raw.event_date,
      notified_at: blankToNull(raw.notified_at),
      description: raw.description.trim(),
      location: blankToNull(raw.location),
      authority_report: hasAuthority ? authority : null,
      currency: raw.currency,
      initial_damage_estimate: raw.initial_damage_estimate,
      cost_center_id: blankToNull(raw.cost_center_id),
      repair_order_reference: blankToNull(raw.repair_order_reference),
      loss_adjuster_name: blankToNull(raw.loss_adjuster_name),
    };
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (!this.canSave()) {
      return;
    }
    const id = this.claim()?.id ?? null;
    const payload = this.payload();
    this.saving.set(true);
    const { outcome, value } = await attempt(() =>
      firstValueFrom(
        id === null ? this.api.createClaim(payload) : this.api.updateClaim(id, payload),
      ),
    );
    this.saving.set(false);
    if (value !== null) {
      this.feedback.success('corporate_insurance.message.claim_saved');
      this.saved.emit(value.data);
    } else {
      bindFieldErrors(this.form, outcome.errors);
      this.feedback.failure(outcome);
    }
  }
}
