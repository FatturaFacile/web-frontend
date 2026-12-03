import { DatePipe } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { catchError, debounceTime, EMPTY, firstValueFrom, of, Subject, switchMap, tap } from 'rxjs';
import {
  isFeatureFlagEnabled,
  MspApiService,
  MspAsset,
  MspDeductionPreview,
  MspTicketOverview,
  PermissionsService,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  attempt,
  errorKey,
  failureOf,
  feedbackOf,
  isModuleUnavailable,
  MSP_MODULE,
  MSP_PREVIEW_DEBOUNCE_MS,
  MspFeedback,
  phaseColor,
  phaseIcon,
} from '../msp.util';
import { MspDeductionChainComponent } from './msp-deduction-chain.component';
import { MspHoursBarComponent } from './msp-hours-bar.component';
import { MspSlaTargetComponent } from './msp-sla-target.component';
import { MspTagComponent } from './msp-tag.component';

/**
 * MSP section of the ticket drawer: the SLA clock (with a clear paused state while the ticket waits for the customer), the linked
 * CMDB assets, the covering Monte Ore contract and a live preview of the hours a time entry would deduct. It stays hidden when the
 * module is off, forbidden or the ticket has no MSP data.
 */
@Component({
  selector: 'app-msp-ticket-panel',
  imports: [
    DatePipe,
    FormsModule,
    MspDeductionChainComponent,
    MspHoursBarComponent,
    MspSlaTargetComponent,
    MspTagComponent,
    NzDividerModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    RouterLink,
    TranslatePipe,
  ],
  styleUrl: '../msp.scss',
  template: `
    @if (available()) {
      <nz-divider></nz-divider>
      <section
        class="msp-ticket-panel"
        data-test="msp-ticket-panel"
        [attr.aria-label]="'MSP.UI.ticket.title' | translate"
      >
        <h4>{{ 'MSP.UI.ticket.title' | translate }}</h4>
        <nz-spin [nzSpinning]="loading()">
          @if (overview(); as data) {
            @if (data.sla; as sla) {
              <div class="toolbar">
                <app-msp-tag
                  enumName="sla_phase"
                  data-test="sla-phase"
                  [value]="sla.phase"
                  [color]="phaseColor(sla.phase)"
                  [icon]="phaseIcon(sla.phase)"
                ></app-msp-tag>
                <span class="hint"
                  >{{ 'MSP.UI.sla.priority' | translate }}: {{ sla.priority }}</span
                >
              </div>
              @if (sla.phase === 'paused') {
                <div class="paused-banner" role="status" data-test="sla-paused">
                  <i class="fa-solid fa-pause" aria-hidden="true"></i>
                  <span>{{ 'MSP.UI.ticket.paused' | translate }}</span>
                  @if (sla.paused_at) {
                    <span class="hint">{{
                      'MSP.UI.ticket.pausedSince'
                        | translate: { date: (sla.paused_at | date: 'short') ?? '' }
                    }}</span>
                  }
                </div>
              }
              <p class="hint">{{ 'MSP.UI.sla.frt' | translate }}</p>
              <app-msp-sla-target
                [target]="sla.snapshot.frt"
                [phase]="sla.phase"
              ></app-msp-sla-target>
              <p class="hint">{{ 'MSP.UI.sla.resolution' | translate }}</p>
              <app-msp-sla-target
                [target]="sla.snapshot.resolution"
                [phase]="sla.phase"
              ></app-msp-sla-target>
            } @else {
              <p class="hint" data-test="no-sla">{{ 'MSP.UI.ticket.noSla' | translate }}</p>
            }

            <h5 class="section-title">{{ 'MSP.UI.ticket.contract' | translate }}</h5>
            @if (data.contract; as contract) {
              <a [routerLink]="['/msp/contracts', contract.id]"
                >{{ contract.contract_number }} · {{ contract.name }}</a
              >
              <app-msp-hours-bar [contract]="contract"></app-msp-hours-bar>

              <h5 class="section-title">{{ 'MSP.UI.ticket.preview' | translate }}</h5>
              <label class="field" for="msp-ticket-minutes">
                <span>{{ 'MSP.UI.simulator.minutes' | translate }}</span>
                <nz-input-number
                  nzId="msp-ticket-minutes"
                  data-test="ticket-minutes"
                  [nzMin]="0"
                  [nzStep]="5"
                  [ngModel]="minutes()"
                  (ngModelChange)="onMinutes($event)"
                ></nz-input-number>
              </label>
              @if (previewError(); as key) {
                <p class="error" data-test="preview-error">{{ key | translate }}</p>
              }
              <app-msp-deduction-chain [preview]="preview()"></app-msp-deduction-chain>
            } @else {
              <p class="hint" data-test="no-contract">
                {{ 'MSP.UI.ticket.noContract' | translate }}
              </p>
            }

            <h5 class="section-title">{{ 'MSP.UI.ticket.assets' | translate }}</h5>
            @if (feedback(); as f) {
              <p [class]="f.type === 'error' ? 'error' : 'hint'" data-test="assets-feedback">
                {{ f.text ?? (f.key | translate: f.params) }}
              </p>
            }
            <nz-select
              nzMode="multiple"
              nzShowSearch
              class="full-width"
              data-test="ticket-assets"
              [nzDisabled]="!canWrite()"
              [nzPlaceHolder]="'MSP.UI.ticket.assetsPlaceholder' | translate"
              [ngModel]="assetIds()"
              (ngModelChange)="saveAssets($event)"
              [attr.aria-label]="'MSP.UI.ticket.assets' | translate"
            >
              @for (asset of options(); track asset.id) {
                <nz-option
                  [nzValue]="asset.id"
                  [nzLabel]="asset.asset_tag + ' · ' + asset.name"
                ></nz-option>
              }
            </nz-select>
          }
        </nz-spin>
      </section>
    }
  `,
})
export class MspTicketPanelComponent {
  private readonly api = inject(MspApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ticketId = input.required<string>();
  /** Customer of the ticket: the asset picker offers the assets of this customer. */
  readonly customerId = input<string | null>(null);

  protected readonly phaseColor = phaseColor;
  protected readonly phaseIcon = phaseIcon;

  protected readonly overview = signal<MspTicketOverview | null>(null);
  protected readonly loading = signal(false);
  /** False once the API refused the module (403 / 404) or while it is off for the user. */
  protected readonly enabled = signal(true);
  protected readonly candidates = signal<MspAsset[]>([]);
  protected readonly feedback = signal<MspFeedback | null>(null);

  protected readonly minutes = signal<number | null>(60);
  protected readonly preview = signal<MspDeductionPreview | null>(null);
  protected readonly previewError = signal<string | null>(null);
  private readonly preview$ = new Subject<void>();

  protected readonly available = computed(
    () => this.enabled() && this.overview() !== null && this.visible(),
  );
  protected readonly assetIds = computed(
    () => this.overview()?.assets.map((asset) => asset.id) ?? [],
  );
  /** Linked assets first, then the other assets of the customer. */
  protected readonly options = computed(() => {
    const linked = this.overview()?.assets ?? [];
    const others = this.candidates().filter(
      (asset) => !linked.some((item) => item.id === asset.id),
    );
    return [...linked, ...others];
  });

  constructor() {
    effect(() => {
      const id = this.ticketId();
      const customerId = this.customerId();
      untracked(() => void this.load(id, customerId));
    });

    this.preview$
      .pipe(
        debounceTime(MSP_PREVIEW_DEBOUNCE_MS),
        switchMap(() => {
          const minutes = this.minutes();
          if (minutes === null || minutes <= 0) {
            this.preview.set(null);
            this.previewError.set(null);
            return of(null);
          }
          return this.api
            .previewTicketDeduction(this.ticketId(), minutes, this.overview()?.sla?.priority)
            .pipe(
              tap((response) => {
                this.preview.set(response.data);
                this.previewError.set(null);
              }),
              catchError((failure: unknown) => {
                this.preview.set(null);
                this.previewError.set(errorKey(failureOf(failure).code));
                return EMPTY;
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  /** The module must be on (feature flag) and readable for the user before anything is requested or shown. */
  private visible(): boolean {
    return isFeatureFlagEnabled(MSP_MODULE) && this.permissions.canRead(MSP_MODULE);
  }

  protected canWrite(): boolean {
    return this.permissions.canWrite(MSP_MODULE);
  }

  private async load(ticketId: string, customerId: string | null): Promise<void> {
    if (!this.visible()) {
      this.enabled.set(false);
      return;
    }
    this.enabled.set(true);
    this.loading.set(true);
    try {
      const data = (await firstValueFrom(this.api.getTicketOverview(ticketId))).data;
      this.overview.set(data);
      this.preview$.next();
    } catch (error) {
      this.overview.set(null);
      if (isModuleUnavailable(error)) {
        this.enabled.set(false);
      }
      this.loading.set(false);
      return;
    }
    this.loading.set(false);
    const owner = customerId ?? this.overview()?.contract?.customer_id ?? null;
    if (owner !== null) {
      try {
        this.candidates.set(
          (await firstValueFrom(this.api.listAssets({ customer_id: owner, per_page: 100 }))).data,
        );
      } catch {
        this.candidates.set([]);
      }
    }
  }

  protected onMinutes(minutes: number | null): void {
    this.minutes.set(minutes);
    this.preview$.next();
  }

  protected async saveAssets(assetIds: string[]): Promise<void> {
    const outcome = await attempt(async () => {
      const data = (
        await firstValueFrom(this.api.setTicketAssets(this.ticketId(), { asset_ids: assetIds }))
      ).data;
      this.overview.set(data);
    });
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, 'MSP.UI.ticket.assetsSaved'));
  }
}
