import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  QiCopqCosts,
  QiDispositionPayload,
  QiNcr,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { NcrDispositionPanelComponent } from './ncr-disposition-panel.component';
import { NcrStore } from './ncr.store';
import { QiErrorComponent } from './qi-error.component';
import {
  copqTotal,
  ncrStatusColor,
  parseNumber,
  QiOutcome,
  QUALITY_INSPECTION_MODULE,
  severityColor,
} from './quality-inspection.util';
import { ReferenceStore } from './reference.store';

type CostField = keyof QiCopqCosts;

const COST_FIELDS: readonly CostField[] = [
  'scrap_cost',
  'rework_labor_cost',
  'rework_material_cost',
  'admin_cost',
  'return_cost',
];

function costsOf(ncr: QiNcr): Record<CostField, string> {
  return {
    scrap_cost: String(ncr.copq.scrap_cost),
    rework_labor_cost: String(ncr.copq.rework_labor_cost),
    rework_material_cost: String(ncr.copq.rework_material_cost),
    admin_cost: String(ncr.copq.admin_cost),
    return_cost: String(ncr.copq.return_cost),
  };
}

/**
 * The detail of an NCR (the drawer of the board): the quarantine state, the COPQ breakdown editor with its total, the
 * disposition action panel with the documents it generated, the close and the 8D investigations linked to it.
 * It works on the {@link NcrStore} of the board that hosts it.
 */
@Component({
  selector: 'app-qi-ncr-detail',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NcrDispositionPanelComponent,
    NzButtonModule,
    NzInputModule,
    NzTagModule,
    QiErrorComponent,
    RouterLink,
    TranslatePipe,
  ],
  styleUrl: './quality-inspection.scss',
  template: `
    @let current = ncr();
    <app-qi-error [outcome]="feedback()" (dismiss)="feedback.set(null)"></app-qi-error>

    <p>
      <strong>{{ current.number }}</strong>
      <nz-tag [nzColor]="severityColor(current.severity)">{{
        'QI.V.' + current.severity | translate
      }}</nz-tag>
      <nz-tag [nzColor]="statusColor(current.status)">{{
        'QI.V.' + current.status | translate
      }}</nz-tag>
      @if (current.is_quarantined) {
        <nz-tag nzColor="volcano" data-test="quarantine">{{
          'QI.F.quarantined' | translate
        }}</nz-tag>
      }
    </p>
    <h3>{{ current.title }}</h3>
    @if (current.description) {
      <p>{{ current.description }}</p>
    }

    <div class="form-grid">
      <div>
        <span class="muted">{{ 'QI.F.source_type' | translate }}</span><br />{{
          'QI.V.' + current.source_type | translate
        }}
      </div>
      <div>
        <span class="muted">{{ 'QI.F.product' | translate }}</span><br />{{
          reference.productLabel(current.product_id)
        }}
      </div>
      <div>
        <span class="muted">{{ 'QI.F.lot' | translate }}</span><br />{{ current.lot_code }}
      </div>
      <div>
        <span class="muted">{{ 'QI.F.supplier' | translate }}</span><br />{{
          reference.supplierLabel(current.supplier_id)
        }}
      </div>
      <div>
        <span class="muted">{{ 'QI.F.quantity' | translate }}</span><br />{{
          current.quantity | number: '1.0-3'
        }}
        {{ current.unit }}
      </div>
      <div>
        <span class="muted">{{ 'QI.F.opened_at' | translate }}</span><br />{{
          current.opened_at | date: 'short'
        }}
      </div>
      @if (current.inspection_id) {
        <div>
          <span class="muted">{{ 'QI.F.inspection' | translate }}</span><br /><a
            [routerLink]="['/quality/inspections', current.inspection_id]"
            data-test="inspection-link"
            >{{ 'QI.A.open_inspection' | translate }}</a
          >
        </div>
      }
    </div>

    <h4 class="section-title">{{ 'QI.S.copq' | translate }}</h4>
    <div class="form-grid" data-test="copq">
      @for (field of costFields; track field) {
        <label class="field" [attr.for]="'qi-copq-' + field">
          <span>{{ 'QI.F.' + field | translate }}</span>
          <input
            nz-input
            type="number"
            min="0"
            step="0.01"
            [id]="'qi-copq-' + field"
            [attr.data-test]="field"
            [disabled]="!editableCosts()"
            [ngModel]="costs()[field]"
            (ngModelChange)="setCost(field, $event)"
          />
        </label>
      }
      <div class="field">
        <span>{{ 'QI.F.total_copq' | translate }}</span>
        <strong data-test="copq-total"
          >{{ total() | number: '1.2-2' }} {{ current.currency }}</strong
        >
      </div>
    </div>
    @if (editableCosts()) {
      <p>
        <button
          nz-button
          type="button"
          data-test="save-costs"
          [nzLoading]="store.saving()"
          (click)="saveCosts()"
        >
          {{ 'QI.A.save_costs' | translate }}
        </button>
      </p>
    }

    <app-qi-disposition-panel
      [ncr]="current"
      [saving]="store.saving()"
      [canApprove]="canWrite"
      (dispose)="dispose($event)"
      (closeNcr)="closeNcr()"
    ></app-qi-disposition-panel>

    <h4 class="section-title">{{ 'QI.S.eight_d' | translate }}</h4>
    <ul class="document-list" data-test="eight-d-list">
      @for (investigation of current.eight_d ?? []; track investigation.id) {
        <li>
          <a [routerLink]="['/quality/eight-d', investigation.id]">{{ investigation.number }}</a>
          <nz-tag>{{ 'QI.DISCIPLINE.' + investigation.current_discipline | translate }}</nz-tag>
          <nz-tag>{{ 'QI.V.' + investigation.status | translate }}</nz-tag>
        </li>
      }
    </ul>
    @if (canWrite && current.status !== 'cancelled') {
      <button
        nz-button
        type="button"
        data-test="open-eight-d"
        [nzType]="current.severity === 'critical' ? 'primary' : 'default'"
        [nzLoading]="store.saving()"
        (click)="openEightD(current)"
      >
        {{
          ((current.eight_d?.length ?? 0) > 0 ? 'QI.A.open_eight_d' : 'QI.A.create_eight_d')
            | translate
        }}
      </button>
    }
  `,
})
export class NcrDetailComponent {
  readonly ncr = input.required<QiNcr>();

  protected readonly store = inject(NcrStore);
  protected readonly reference = inject(ReferenceStore);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(QUALITY_INSPECTION_MODULE);
  protected readonly costFields = COST_FIELDS;
  protected readonly severityColor = severityColor;
  protected readonly statusColor = ncrStatusColor;
  protected readonly feedback = signal<QiOutcome | null>(null);

  /** The cost fields as typed; they reset to the costs of the NCR whenever it changes. */
  protected readonly costs = linkedSignal<QiNcr, Record<CostField, string>>({
    source: this.ncr,
    computation: (ncr) => costsOf(ncr),
  });
  protected readonly total = computed(() => copqTotal(this.numericCosts()));
  protected readonly editableCosts = computed(
    () => this.canWrite && (this.ncr().status === 'open' || this.ncr().status === 'dispositioned'),
  );

  private numericCosts(): QiCopqCosts {
    const costs = this.costs();
    const value = (field: CostField): number => Math.max(0, parseNumber(costs[field]) ?? 0);

    return {
      scrap_cost: value('scrap_cost'),
      rework_labor_cost: value('rework_labor_cost'),
      rework_material_cost: value('rework_material_cost'),
      admin_cost: value('admin_cost'),
      return_cost: value('return_cost'),
    };
  }

  protected setCost(field: CostField, value: string | number | null): void {
    this.costs.update((costs) => ({ ...costs, [field]: value === null ? '' : String(value) }));
  }

  protected async saveCosts(): Promise<void> {
    this.report(await this.store.update(this.ncr().id, this.numericCosts()), 'QI.M.saved');
  }

  protected async dispose(payload: QiDispositionPayload): Promise<void> {
    this.report(await this.store.disposition(this.ncr().id, payload), 'QI.M.disposition_executed');
  }

  protected async closeNcr(): Promise<void> {
    this.report(await this.store.closeNcr(this.ncr().id), 'QI.M.ncr_closed');
  }

  /** Opens the investigation linked to the NCR, or starts one named after it. */
  protected async openEightD(ncr: QiNcr): Promise<void> {
    const existing = ncr.eight_d?.[0];
    if (existing !== undefined) {
      await this.router.navigate(['/quality/eight-d', existing.id]);

      return;
    }
    const outcome = await this.store.startEightD(ncr, `${ncr.number} · ${ncr.title}`.slice(0, 190));
    if (outcome.ok && outcome.eightDId !== null) {
      this.message.success(this.i18n.instant('QI.M.eight_d_created'));
      await this.router.navigate(['/quality/eight-d', outcome.eightDId]);
    } else {
      this.feedback.set(outcome);
    }
  }

  private report(outcome: QiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.feedback.set(null);
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.feedback.set(outcome);
    }
  }
}
