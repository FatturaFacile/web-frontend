import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  PW_CAMPAIGN_TYPES,
  PW_CONTRACT_TIERS,
  PwCampaignPayload,
  PwCampaignType,
  PwContractTier,
} from '@core';
import { TranslatePipe } from '@shared';
import { PoolWellnessDashboardStore, PoolWellnessLookupStore } from './pool-wellness.stores';
import {
  blankToNull,
  defaultCampaignWindow,
  feedbackOf,
  isValidPeriod,
  PwFeedback,
  splitList,
} from './pool-wellness.util';

/** What the campaign form holds. */
export interface PwCampaignDraft {
  campaign_type: PwCampaignType;
  from: string;
  to: string;
  zones: string[];
  postal_codes: string[];
  technician_ids: string[];
  crew_label: string;
  contract_tiers: PwContractTier[];
  assign_technician_id: string | null;
  assign_crew_label: string;
}

export function blankCampaign(now: Date = new Date()): PwCampaignDraft {
  return {
    campaign_type: 'OPENING',
    ...defaultCampaignWindow(now),
    zones: [],
    postal_codes: [],
    technician_ids: [],
    crew_label: '',
    contract_tiers: [],
    assign_technician_id: null,
    assign_crew_label: '',
  };
}

/** The payload of the API: the empty filters are left out so that the campaign covers every installation. */
export function campaignPayload(draft: PwCampaignDraft): PwCampaignPayload {
  const crew = blankToNull(draft.crew_label);
  const assignCrew = blankToNull(draft.assign_crew_label);
  return {
    campaign_type: draft.campaign_type,
    from: draft.from,
    to: draft.to,
    ...(draft.zones.length > 0 ? { zones: draft.zones } : {}),
    ...(draft.postal_codes.length > 0 ? { postal_codes: draft.postal_codes } : {}),
    ...(draft.technician_ids.length > 0 ? { technician_ids: draft.technician_ids } : {}),
    ...(crew === null ? {} : { crew_label: crew }),
    ...(draft.contract_tiers.length > 0 ? { contract_tiers: draft.contract_tiers } : {}),
    ...(draft.assign_technician_id === null
      ? {}
      : { assign_technician_id: draft.assign_technician_id }),
    ...(assignCrew === null ? {} : { assign_crew_label: assignCrew }),
  };
}

/**
 * Seasonal campaign planner: the form picks the type of campaign, the window and the filters (zones, postal codes, technicians,
 * contract tiers) and the assignment; the API previews the visits it would create and the installations it skips, and only the
 * confirmation creates them.
 */
@Component({
  selector: 'app-pool-campaign-drawer',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './pool-wellness.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="open()"
      [nzTitle]="'POOL.UI.campaign.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="campaign-feedback"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }

        <div class="form-grid">
          <label class="field" for="pw-campaign-type">
            <span>{{ 'POOL.UI.campaign.type' | translate }} *</span>
            <nz-select
              nzId="pw-campaign-type"
              data-test="campaign-type"
              [ngModel]="draft().campaign_type"
              (ngModelChange)="patch({ campaign_type: $event })"
            >
              @for (type of types; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'POOL.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-campaign-from">
            <span>{{ 'POOL.UI.campaign.from' | translate }} *</span>
            <input
              nz-input
              id="pw-campaign-from"
              type="date"
              data-test="campaign-from"
              [ngModel]="draft().from"
              (ngModelChange)="patch({ from: $event })"
            />
          </label>
          <label class="field" for="pw-campaign-to">
            <span>{{ 'POOL.UI.campaign.to' | translate }} *</span>
            <input
              nz-input
              id="pw-campaign-to"
              type="date"
              data-test="campaign-to"
              [ngModel]="draft().to"
              (ngModelChange)="patch({ to: $event })"
            />
            @if (!periodValid()) {
              <small class="error" data-test="period-error">{{
                'POOL.UI.campaign.periodInvalid' | translate
              }}</small>
            }
          </label>
          <label class="field" for="pw-campaign-zones">
            <span>{{ 'POOL.UI.campaign.zones' | translate }}</span>
            <nz-select
              nzMode="tags"
              nzId="pw-campaign-zones"
              [nzTokenSeparators]="[',']"
              [ngModel]="draft().zones"
              (ngModelChange)="patch({ zones: $event })"
            ></nz-select>
          </label>
          <label class="field" for="pw-campaign-postal">
            <span>{{ 'POOL.UI.campaign.postalCodes' | translate }}</span>
            <nz-select
              nzMode="tags"
              nzId="pw-campaign-postal"
              [nzTokenSeparators]="[',', ' ']"
              [ngModel]="draft().postal_codes"
              (ngModelChange)="patch({ postal_codes: splitAll($event) })"
            ></nz-select>
          </label>
          <label class="field" for="pw-campaign-tiers">
            <span>{{ 'POOL.UI.campaign.contractTiers' | translate }}</span>
            <nz-select
              nzMode="multiple"
              nzId="pw-campaign-tiers"
              [ngModel]="draft().contract_tiers"
              (ngModelChange)="patch({ contract_tiers: $event })"
            >
              @for (tier of tiers; track tier) {
                <nz-option [nzValue]="tier" [nzLabel]="'POOL.V.' + tier | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-campaign-technicians">
            <span>{{ 'POOL.UI.campaign.technicians' | translate }}</span>
            <nz-select
              nzMode="multiple"
              nzId="pw-campaign-technicians"
              [ngModel]="draft().technician_ids"
              (ngModelChange)="patch({ technician_ids: $event })"
            >
              @for (technician of lookup.technicians(); track technician.id) {
                <nz-option [nzValue]="technician.id" [nzLabel]="technician.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-campaign-crew">
            <span>{{ 'POOL.UI.campaign.crewFilter' | translate }}</span>
            <input
              nz-input
              id="pw-campaign-crew"
              [ngModel]="draft().crew_label"
              (ngModelChange)="patch({ crew_label: $event })"
            />
          </label>
          <label class="field" for="pw-campaign-assign-technician">
            <span>{{ 'POOL.UI.campaign.assignTechnician' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="pw-campaign-assign-technician"
              [ngModel]="draft().assign_technician_id"
              (ngModelChange)="patch({ assign_technician_id: $event ?? null })"
            >
              @for (technician of lookup.technicians(); track technician.id) {
                <nz-option [nzValue]="technician.id" [nzLabel]="technician.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-campaign-assign-crew">
            <span>{{ 'POOL.UI.campaign.assignCrew' | translate }}</span>
            <input
              nz-input
              id="pw-campaign-assign-crew"
              [ngModel]="draft().assign_crew_label"
              (ngModelChange)="patch({ assign_crew_label: $event })"
            />
          </label>
        </div>

        <div class="toolbar section-title">
          <button
            nz-button
            data-test="campaign-preview"
            [disabled]="!periodValid() || store.previewing()"
            (click)="preview()"
          >
            {{ 'POOL.UI.campaign.preview' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            data-test="campaign-confirm"
            [disabled]="!canConfirm()"
            [nzLoading]="saving()"
            (click)="confirm()"
          >
            {{ 'POOL.UI.campaign.confirm' | translate }}
          </button>
        </div>

        <nz-spin [nzSpinning]="store.previewing()">
          @if (store.previewError(); as problem) {
            <nz-alert
              class="feedback"
              data-test="preview-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="problem.message ?? ('POOL.UI.error.unknown' | translate)"
            ></nz-alert>
          }

          @if (store.preview(); as preview) {
            <h4 class="section-title" data-test="preview-total">
              {{ 'POOL.UI.campaign.previewTotal' | translate: { count: preview.total } }}
            </h4>
            @if (!inSync()) {
              <nz-alert
                class="feedback"
                data-test="preview-stale"
                nzType="warning"
                nzShowIcon
                [nzMessage]="'POOL.UI.campaign.previewStale' | translate"
              ></nz-alert>
            }
            <nz-table
              #table
              nzSize="small"
              [nzData]="preview.visits"
              [nzShowPagination]="preview.visits.length > 10"
              [nzPageSize]="10"
              [nzNoResult]="'POOL.UI.empty.previewVisits' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'POOL.UI.column.date' | translate }}</th>
                  <th>{{ 'POOL.UI.column.installation' | translate }}</th>
                  <th>{{ 'POOL.UI.column.zone' | translate }}</th>
                  <th>{{ 'POOL.UI.column.visitType' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (visit of table.data; track visit.installation_id + visit.scheduled_date) {
                  <tr data-test="preview-row">
                    <td>{{ visit.scheduled_date | date: 'mediumDate' }}</td>
                    <td>{{ visit.installation_name }}</td>
                    <td>{{ visit.zone ?? '—' }}</td>
                    <td>{{ 'POOL.V.' + visit.visit_type | translate }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>

            @if (preview.skipped.length > 0) {
              <h4 class="section-title">
                {{ 'POOL.UI.campaign.skipped' | translate: { count: preview.skipped.length } }}
              </h4>
              <ul class="plain-list" data-test="skipped-list">
                @for (skip of preview.skipped; track skip.installation_id) {
                  <li>
                    {{ skip.installation_name }} · {{ 'POOL.SKIP.' + skip.reason_code | translate }}
                  </li>
                }
              </ul>
            }
          }

          @if (store.result(); as result) {
            <nz-alert
              class="feedback"
              data-test="campaign-result"
              nzType="success"
              nzShowIcon
              [nzMessage]="'POOL.UI.campaign.created' | translate: { count: result.created }"
              [nzDescription]="zonesText()"
            ></nz-alert>
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
})
export class PoolCampaignDrawerComponent {
  protected readonly store = inject(PoolWellnessDashboardStore);
  protected readonly lookup = inject(PoolWellnessLookupStore);

  readonly open = input(false);
  readonly closed = output<void>();
  readonly created = output<void>();

  protected readonly types = PW_CAMPAIGN_TYPES;
  protected readonly tiers = PW_CONTRACT_TIERS;
  protected readonly draft = signal<PwCampaignDraft>(blankCampaign());
  protected readonly feedback = signal<PwFeedback | null>(null);
  protected readonly saving = signal(false);
  /** The payload the visible preview answers: the confirmation is only offered while the form still matches it. */
  private readonly previewedKey = signal<string | null>(null);

  protected readonly periodValid = computed(() =>
    isValidPeriod(this.draft().from, this.draft().to),
  );
  protected readonly inSync = computed(
    () => this.previewedKey() === JSON.stringify(campaignPayload(this.draft())),
  );
  protected readonly canConfirm = computed(
    () =>
      this.periodValid() &&
      !this.saving() &&
      this.inSync() &&
      (this.store.preview()?.total ?? 0) > 0,
  );
  protected readonly zonesText = computed(() =>
    (this.store.result()?.zones ?? []).map((zone) => `${zone.zone}: ${zone.visits}`).join(' · '),
  );

  protected patch(change: Partial<PwCampaignDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
    this.feedback.set(null);
  }

  /** The postal code tags may hold several codes typed together ("6900 6901"). */
  protected splitAll(values: readonly string[]): string[] {
    return splitList(values.join(','));
  }

  protected async preview(): Promise<void> {
    this.feedback.set(null);
    const payload = campaignPayload(this.draft());
    await this.store.previewCampaign(payload);
    this.previewedKey.set(this.store.preview() === null ? null : JSON.stringify(payload));
  }

  protected async confirm(): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.createCampaign(campaignPayload(this.draft()));
    this.saving.set(false);
    if (outcome.ok) {
      this.previewedKey.set(null);
      this.created.emit();
      return;
    }
    this.feedback.set(feedbackOf(outcome, 'POOL.UI.campaign.created'));
  }
}
