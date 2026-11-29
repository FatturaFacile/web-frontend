import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  EW_LASER_FORMATS,
  EW_STAGES,
  EwCaliber,
  EwColorway,
  EwLaserFormat,
  EwLensType,
  EwLot,
  EwLotPayload,
  EwLotStage,
  EwStage,
  EyewearApiService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EyewearContactSelectComponent } from './eyewear-contact-select.component';
import { EwLookupStore, EwLotsStore } from './eyewear.stores';
import {
  activeStage,
  EwFeedback,
  feedbackOf,
  lotProgress,
  lotStatusColor,
  scrapColor,
  scrapLevel,
  scrapOf,
  stageStatusColor,
  toNumber,
} from './eyewear.util';

interface LotForm {
  model_id: string | null;
  colorway_id: string | null;
  caliber_id: string | null;
  quantity: number;
  lens_type: EwLensType | null;
  planned_start: string;
  allow_shortfall: boolean;
}

function emptyLot(): LotForm {
  return {
    model_id: null,
    colorway_id: null,
    caliber_id: null,
    quantity: 100,
    lens_type: null,
    planned_start: '',
    allow_shortfall: false,
  };
}

/**
 * Production lots through the chained subcontracting stages: the explosion of the parametric bill of materials with the stock check, the
 * launch with the workshop of every stage, the stage gate pipeline with the scrap variance, the hand over between workshops (triangulation
 * delivery note) and the laser engraving job.
 */
@Component({
  selector: 'app-eyewear-lots',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    EyewearContactSelectComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EwLotsStore],
  styleUrl: './eyewear.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EYEWEAR_LOTS' | translate"
      [subtitle]="'eyewear.section.lotsSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="ew-lot-status">
        <span>{{ 'eyewear.filter.status' | translate }}</span>
        <nz-select
          nzId="ew-lot-status"
          nzAllowClear
          [(ngModel)]="statusFilter"
          (ngModelChange)="reload()"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'eyewear.lotStatus.' + status | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-lot" (click)="openForm()">
        {{ 'eyewear.action.newLot' | translate }}
      </button>
    </div>

    <div class="layout-two">
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table #table [nzData]="store.items()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'eyewear.column.reference' | translate }}</th>
              <th>{{ 'eyewear.column.article' | translate }}</th>
              <th>{{ 'eyewear.column.quantity' | translate }}</th>
              <th>{{ 'eyewear.column.status' | translate }}</th>
              <th>{{ 'eyewear.column.progress' | translate }}</th>
              <th>{{ 'eyewear.column.eta' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (lot of table.data; track lot.id) {
              <tr data-test="lot-row">
                <td>{{ lot.reference }}</td>
                <td>{{ lot.model_name }} {{ lot.colorway_code }} {{ lot.caliber_label }}</td>
                <td>{{ lot.quantity_planned }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(lot)">{{
                    'eyewear.lotStatus.' + lot.status | translate
                  }}</nz-tag>
                </td>
                <td><nz-progress [nzPercent]="progress(lot)" nzSize="small"></nz-progress></td>
                <td>{{ lot.eta ?? '—' }}</td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="open-lot"
                    (click)="store.open(lot.id)"
                  >
                    {{ 'eyewear.action.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>

      @if (store.detail(); as lot) {
        <section data-test="lot-detail">
          <h3>{{ lot.reference }}</h3>
          <p class="hint">
            {{ lot.model_name }} {{ lot.colorway_code }} {{ lot.caliber_label }} ·
            {{ 'eyewear.label.start' | translate }} {{ lot.quantity_start }} ·
            {{ 'eyewear.label.good' | translate }} {{ lot.quantity_good }} ·
            {{ 'eyewear.label.scrap' | translate }} {{ lot.quantity_scrap }}
          </p>
          <div class="toolbar">
            @for (format of formats; track format) {
              <button
                nz-button
                nzSize="small"
                [attr.data-test]="'laser-' + format"
                (click)="exportLaser(lot, format)"
              >
                {{ 'eyewear.laserFormat.' + format | translate }}
              </button>
            }
            <button nz-button nzSize="small" (click)="store.close()">
              {{ 'eyewear.action.close' | translate }}
            </button>
          </div>
        </section>
      }
    </div>

    @if (store.detail(); as lot) {
      <h3 class="section-title">{{ 'eyewear.section.pipeline' | translate }}</h3>
      <div class="pipeline" data-test="pipeline">
        @for (stage of lot.stages; track stage.id) {
          <div class="gate" data-test="gate" [class]="gateClass(stage)">
            <span class="gate-title"
              >{{ stage.sequence }}. {{ 'eyewear.stage.' + stage.stage | translate }}</span
            >
            <nz-tag [nzColor]="stageColor(stage)">{{
              'eyewear.stageStatus.' + stage.status | translate
            }}</nz-tag>
            <span>{{ stage.subcontractor_name ?? ('eyewear.label.inHouse' | translate) }}</span>
            <span>{{ stage.quantity_in }} → {{ stage.quantity_out }}</span>
            @if (stage.status === 'DONE') {
              <nz-tag data-test="scrap-badge" [nzColor]="scrapTag(stage)">
                {{ toNumber(stage.scrap_percent) | number: '1.0-2' }}% /
                {{ toNumber(stage.expected_scrap_percent) | number: '1.0-2' }}%
              </nz-tag>
            }
            @if (stage.status === 'IN_PROGRESS') {
              <button
                nz-button
                nzSize="small"
                nzType="primary"
                data-test="complete-stage"
                (click)="openTransfer(stage)"
              >
                {{ 'eyewear.action.completeStage' | translate }}
              </button>
            }
          </div>
        }
      </div>

      <h3 class="section-title">{{ 'eyewear.section.transfers' | translate }}</h3>
      <nz-table #moves [nzData]="lot.transfers" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'eyewear.column.from' | translate }}</th>
            <th>{{ 'eyewear.column.to' | translate }}</th>
            <th>{{ 'eyewear.column.quantity' | translate }}</th>
            <th>{{ 'eyewear.column.scrap' | translate }}</th>
            <th>{{ 'eyewear.column.ddt' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (move of moves.data; track move.id) {
            <tr data-test="transfer-row">
              <td>{{ move.from_name ?? '—' }}</td>
              <td>{{ move.to_name ?? '—' }}</td>
              <td>{{ move.quantity }}</td>
              <td>{{ move.scrap_quantity }}</td>
              <td>
                {{ 'eyewear.ddtType.' + move.ddt_type | translate }}
                @if (move.ddt_number) {
                  <span class="mono">{{ move.ddt_number }}</span>
                }
              </td>
              <td>
                @if (move.ddt_number) {
                  <button nz-button nzSize="small" (click)="downloadDdt(move)">
                    {{ 'eyewear.action.downloadDdt' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'eyewear.section.lotForm' | translate"
      [nzOkText]="'eyewear.action.launchLot' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      [nzOkDisabled]="!canSubmit()"
      nzWidth="900px"
      (nzOnOk)="launch()"
      (nzOnCancel)="closeForm()"
    >
      <ng-container *nzModalContent>
        @if (formError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ew-lot-model">
            <span>{{ 'eyewear.column.model' | translate }}</span>
            <nz-select
              nzId="ew-lot-model"
              [ngModel]="form.model_id"
              (ngModelChange)="selectModel($event)"
            >
              @for (model of lookup.models(); track model.id) {
                <nz-option
                  [nzValue]="model.id"
                  [nzLabel]="model.code + ' ' + model.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-lot-colorway">
            <span>{{ 'eyewear.column.colorway' | translate }}</span>
            <nz-select nzId="ew-lot-colorway" [(ngModel)]="form.colorway_id">
              @for (colorway of colorways(); track colorway.id) {
                <nz-option
                  [nzValue]="colorway.id"
                  [nzLabel]="colorway.code + ' ' + colorway.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-lot-caliber">
            <span>{{ 'eyewear.column.caliber' | translate }}</span>
            <nz-select nzId="ew-lot-caliber" [(ngModel)]="form.caliber_id">
              @for (caliber of calibers(); track caliber.id) {
                <nz-option [nzValue]="caliber.id" [nzLabel]="caliber.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-lot-qty">
            <span>{{ 'eyewear.field.quantity' | translate }}</span>
            <nz-input-number
              nzId="ew-lot-qty"
              [nzMin]="1"
              [(ngModel)]="form.quantity"
            ></nz-input-number>
          </label>
          <label class="field" for="ew-lot-start">
            <span>{{ 'eyewear.field.plannedStart' | translate }}</span>
            <input nz-input id="ew-lot-start" type="date" [(ngModel)]="form.planned_start" />
          </label>
        </div>

        <h4 class="section-title">{{ 'eyewear.section.stageWorkshops' | translate }}</h4>
        <div class="form-grid">
          @for (stage of stages; track stage) {
            <label class="field" [for]="'ew-ws-' + stage">
              <span>{{ 'eyewear.stage.' + stage | translate }}</span>
              <app-eyewear-contact-select
                [inputId]="'ew-ws-' + stage"
                [value]="workshops()[stage] ?? null"
                (valueChange)="setWorkshop(stage, $event)"
              ></app-eyewear-contact-select>
            </label>
          }
        </div>

        <div class="toolbar">
          <button nz-button data-test="explode" [disabled]="!canSubmit()" (click)="explode()">
            {{ 'eyewear.action.explodeBom' | translate }}
          </button>
          <label class="field" for="ew-lot-shortfall">
            <span>{{ 'eyewear.field.allowShortfall' | translate }}</span>
            <nz-switch [(ngModel)]="form.allow_shortfall"></nz-switch>
          </label>
        </div>

        @if (store.explosion(); as plan) {
          <p data-test="explosion-summary">
            {{
              'eyewear.message.explosion' | translate: { start: plan.quantity_start, eta: plan.eta }
            }}
          </p>
          @if (plan.shortfalls.length > 0) {
            <nz-alert
              data-test="shortfall-alert"
              class="feedback"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'eyewear.alert.shortfall' | translate: { count: plan.shortfalls.length }"
            ></nz-alert>
          }
          <nz-table #req [nzData]="plan.requirements" [nzShowPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'eyewear.column.componentType' | translate }}</th>
                <th>{{ 'eyewear.column.componentCode' | translate }}</th>
                <th>{{ 'eyewear.column.required' | translate }}</th>
                <th>{{ 'eyewear.column.available' | translate }}</th>
                <th>{{ 'eyewear.column.shortfall' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of req.data; track row.component_type + row.component_code) {
                <tr data-test="requirement-row">
                  <td>{{ 'eyewear.bomType.' + row.component_type | translate }}</td>
                  <td>{{ row.component_code }}</td>
                  <td>{{ row.required }} {{ row.unit }}</td>
                  <td>{{ row.available ?? '—' }}</td>
                  <td>
                    @if (row.shortfall > 0) {
                      <nz-tag nzColor="red">{{ row.shortfall }}</nz-tag>
                    } @else {
                      <span class="muted">0</span>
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
      [nzVisible]="transferStage() !== null"
      [nzTitle]="'eyewear.section.transferForm' | translate"
      [nzOkText]="'eyewear.action.completeStage' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      [nzOkDisabled]="quantityOut < 1"
      (nzOnOk)="transfer()"
      (nzOnCancel)="transferStage.set(null)"
    >
      <ng-container *nzModalContent>
        @if (formError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        @if (transferStage(); as stage) {
          <p>
            {{ 'eyewear.stage.' + stage.stage | translate }} ·
            {{ 'eyewear.label.piecesIn' | translate }} {{ stage.quantity_in }}
          </p>
          <div class="form-grid">
            <label class="field" for="ew-xfer-out">
              <span>{{ 'eyewear.field.quantityOut' | translate }}</span>
              <nz-input-number
                nzId="ew-xfer-out"
                [nzMin]="1"
                [nzMax]="stage.quantity_in"
                [(ngModel)]="quantityOut"
              ></nz-input-number>
            </label>
            <label class="field" for="ew-xfer-scrap">
              <span>{{ 'eyewear.field.scrapQuantity' | translate }}</span>
              <input
                nz-input
                id="ew-xfer-scrap"
                readonly
                [value]="scrapOf(stage.quantity_in, quantityOut)"
              />
            </label>
            <label class="field" for="ew-xfer-next">
              <span>{{ 'eyewear.field.nextWorkshop' | translate }}</span>
              <app-eyewear-contact-select
                inputId="ew-xfer-next"
                [(value)]="nextWorkshop"
              ></app-eyewear-contact-select>
            </label>
            <label class="field" for="ew-xfer-direct">
              <span>{{ 'eyewear.field.directDelivery' | translate }}</span>
              <nz-switch [(ngModel)]="direct"></nz-switch>
            </label>
            <label class="field" for="ew-xfer-notes">
              <span>{{ 'eyewear.field.notes' | translate }}</span>
              <input nz-input id="ew-xfer-notes" [(ngModel)]="notes" />
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class EyewearLotsComponent implements OnInit {
  protected readonly store = inject(EwLotsStore);
  protected readonly lookup = inject(EwLookupStore);
  private readonly api = inject(EyewearApiService);

  protected readonly stages = EW_STAGES;
  protected readonly formats = EW_LASER_FORMATS;
  protected readonly statuses = ['PLANNED', 'IN_PRODUCTION', 'COMPLETED', 'CANCELLED'] as const;
  protected readonly toNumber = toNumber;
  protected readonly scrapOf = scrapOf;

  protected readonly feedback = signal<EwFeedback | null>(null);
  protected readonly formError = signal<EwFeedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly transferStage = signal<EwLotStage | null>(null);
  protected readonly colorways = signal<EwColorway[]>([]);
  protected readonly calibers = signal<EwCaliber[]>([]);
  protected readonly workshops = signal<Partial<Record<EwStage, string | null>>>({});

  protected statusFilter: string | null = null;
  protected form: LotForm = emptyLot();
  protected quantityOut = 0;
  protected nextWorkshop: string | null = null;
  protected direct = true;
  protected notes = '';

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load()]);
  }

  protected reload(): Promise<void> {
    return this.store.load({ status: this.statusFilter ?? undefined });
  }

  protected progress(lot: EwLot): number {
    return lotProgress(lot.stages);
  }

  protected statusColor(lot: EwLot): string {
    return lotStatusColor(lot.status);
  }

  protected stageColor(stage: EwLotStage): string {
    return stageStatusColor(stage.status);
  }

  protected scrapTag(stage: EwLotStage): string {
    return scrapColor(scrapLevel(stage));
  }

  protected gateClass(stage: EwLotStage): string {
    const level = scrapLevel(stage);
    return `gate ${stage.status === 'DONE' ? 'done' : stage.status === 'IN_PROGRESS' ? 'active' : 'pending'}${level === 'alert' ? ' alert' : ''}`;
  }

  protected canSubmit(): boolean {
    return (
      this.form.model_id !== null &&
      this.form.colorway_id !== null &&
      this.form.caliber_id !== null &&
      this.form.quantity >= 1
    );
  }

  protected openForm(): void {
    this.form = emptyLot();
    this.workshops.set({});
    this.colorways.set([]);
    this.calibers.set([]);
    this.formError.set(null);
    this.store.clearExplosion();
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.store.clearExplosion();
    this.formOpen.set(false);
  }

  protected async selectModel(id: string | null): Promise<void> {
    this.form = { ...this.form, model_id: id, colorway_id: null, caliber_id: null };
    this.colorways.set([]);
    this.calibers.set([]);
    if (id === null) {
      return;
    }
    try {
      const model = (await firstValueFrom(this.api.getModel(id))).data;
      this.colorways.set(model.colorways.filter((colorway) => colorway.is_active));
      this.calibers.set(model.calibers);
    } catch {
      this.colorways.set([]);
    }
  }

  protected setWorkshop(stage: EwStage, contactId: string | null): void {
    this.workshops.update((current) => ({ ...current, [stage]: contactId }));
  }

  private payload(): EwLotPayload {
    return {
      model_id: this.form.model_id ?? '',
      colorway_id: this.form.colorway_id ?? '',
      caliber_id: this.form.caliber_id ?? '',
      quantity: this.form.quantity,
      lens_type: this.form.lens_type,
      planned_start: this.form.planned_start === '' ? null : this.form.planned_start,
      allow_shortfall: this.form.allow_shortfall,
      stages: this.stages.map((stage) => ({
        stage,
        subcontractor_contact_id: this.workshops()[stage] ?? null,
      })),
    };
  }

  protected async explode(): Promise<void> {
    const outcome = await this.store.explode(this.payload());
    this.formError.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }

  protected async launch(): Promise<void> {
    const outcome = await this.store.launch(this.payload());
    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'eyewear.message.lotLaunched'));
    } else {
      this.formError.set(feedbackOf(outcome, ''));
    }
  }

  protected openTransfer(stage: EwLotStage): void {
    this.quantityOut = stage.quantity_in;
    this.nextWorkshop = null;
    this.direct = true;
    this.notes = '';
    this.formError.set(null);
    this.transferStage.set(stage);
  }

  protected async transfer(): Promise<void> {
    const lot = this.store.detail();
    const stage = this.transferStage() ?? (lot === null ? null : activeStage(lot.stages));
    if (lot === null || stage === null) {
      return;
    }
    const outcome = await this.store.transfer(lot.id, {
      stage_id: stage.id,
      quantity_out: this.quantityOut,
      scrap_quantity: scrapOf(stage.quantity_in, this.quantityOut),
      next_subcontractor_contact_id: this.nextWorkshop,
      direct: this.direct,
      notes: this.notes.trim() === '' ? null : this.notes.trim(),
    });
    if (outcome.ok) {
      this.transferStage.set(null);
      this.feedback.set(
        feedbackOf(
          outcome,
          this.store.lastTransfer()?.over_scrap === true
            ? 'eyewear.message.stageTransferredOverScrap'
            : 'eyewear.message.stageTransferred',
        ),
      );
    } else {
      this.formError.set(feedbackOf(outcome, ''));
    }
  }

  protected async exportLaser(lot: EwLot, format: EwLaserFormat): Promise<void> {
    const outcome = await this.store.downloadLaser(lot, format);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async downloadDdt(move: EwLot['transfers'][number]): Promise<void> {
    const outcome = await this.store.downloadDdt(move);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}
