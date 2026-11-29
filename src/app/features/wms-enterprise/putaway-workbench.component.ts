import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTableModule } from 'ng-zorro-antd/table';
import { WePutawayBreakdown, WePutawaySuggestion } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WeFeedbackComponent, WeTagComponent } from './we-shared.components';
import { WeLoadUnitStore, WeLookupStore } from './we.stores';
import {
  loadUnitStatusColor,
  loadUnitStatusIcon,
  normalizeScan,
  sameCode,
  scorePercent,
  trimQuantity,
} from './we.util';

/** The weights of the score (they add up to 100): the same the API applies. */
const WEIGHTS: WePutawayBreakdown = { velocity: 30, capacity: 25, consolidation: 25, distance: 20 };

/**
 * Operator workbench of the directed putaway: scan the SSCC of the unit, read the ranked bins with the breakdown of their
 * score, then scan the source and the destination bin to confirm. The move posts the stock through the inventory ledger.
 */
@Component({
  selector: 'app-we-putaway-workbench',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzProgressModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
    WeFeedbackComponent,
    WeTagComponent,
  ],
  styleUrl: './we.scss',
  template: `
    <app-page-header
      [title]="'WMSENT.UI.putaway.title' | translate"
      [subtitle]="'WMSENT.UI.putaway.subtitle' | translate"
    ></app-page-header>

    <app-we-feedback [feedback]="feedback()" (closed)="feedback.set(null)"></app-we-feedback>
    <app-we-feedback
      [feedback]="store.feedback()"
      (closed)="store.clearFeedback()"
    ></app-we-feedback>

    <nz-card [nzTitle]="'WMSENT.UI.putaway.step1' | translate" style="margin-bottom: 16px">
      <div class="toolbar" style="margin-bottom: 0">
        <div class="field we-scan" style="flex: 1">
          <label for="we-put-scan">{{ 'WMSENT.UI.putaway.scanUnit' | translate }}</label>
          <input
            id="we-put-scan"
            nz-input
            autocomplete="off"
            [ngModel]="unitScan()"
            (ngModelChange)="unitScan.set($event)"
            (keydown.enter)="findUnit()"
            [placeholder]="'WMSENT.UI.units.scanPlaceholder' | translate"
          />
        </div>
        <button nz-button nzType="primary" (click)="findUnit()">
          {{ 'WMSENT.UI.putaway.find' | translate }}
        </button>
      </div>
      @if (unit(); as current) {
        <p style="margin-top: 12px">
          <strong>{{ current.lpn }}</strong> · <span class="mono">{{ current.sscc }}</span> ·
          {{ 'WMSENT.V.container_' + current.container_type | translate }} ·
          <app-we-tag
            [value]="current.status"
            [color]="statusColor()"
            [icon]="statusIcon()"
          ></app-we-tag>
          · {{ 'WMSENT.UI.units.location' | translate }}: {{ current.bin?.code ?? '-' }} ·
          {{ current.metrics?.gross_weight_kg | number: '1.1-3' }} kg ·
          {{ trim(current.metrics?.quantity) }}
          {{ 'WMSENT.UI.putaway.pieces' | translate }}
        </p>
      }
    </nz-card>

    @if (unit(); as current) {
      <nz-card [nzTitle]="'WMSENT.UI.putaway.step2' | translate" style="margin-bottom: 16px">
        <div class="toolbar">
          <button nz-button (click)="store.loadSuggestions(current.id)" [disabled]="store.busy()">
            <i class="fa-solid fa-route" aria-hidden="true"></i>
            {{ 'WMSENT.UI.putaway.suggest' | translate }}
          </button>
        </div>
        <nz-table
          #suggestionTable
          [nzData]="store.suggestions()"
          nzSize="small"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'WMSENT.UI.putaway.bin' | translate }}</th>
              <th>{{ 'WMSENT.UI.putaway.score' | translate }}</th>
              <th>{{ 'WMSENT.UI.putaway.breakdown' | translate }}</th>
              <th>{{ 'WMSENT.UI.putaway.distance' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (suggestion of suggestionTable.data; track suggestion.bin_id) {
              <tr [class.ant-table-row-selected]="chosen()?.bin_id === suggestion.bin_id">
                <td>
                  <strong>{{ suggestion.full_path_code ?? suggestion.code }}</strong>
                  <div class="hint">{{ suggestion.zone_code }}</div>
                </td>
                <td>
                  <strong>{{ suggestion.score | number: '1.0-1' }}</strong> / 100
                </td>
                <td style="min-width: 320px">
                  @for (criterion of criteria; track criterion) {
                    <div class="we-score">
                      <span>{{ 'WMSENT.UI.putaway.criterion_' + criterion | translate }}</span>
                      <nz-progress
                        [nzPercent]="percent(suggestion, criterion)"
                        nzSize="small"
                        [nzShowInfo]="false"
                        [attr.aria-label]="'WMSENT.UI.putaway.criterion_' + criterion | translate"
                      ></nz-progress>
                      <span
                        >{{ suggestion.breakdown[criterion] | number: '1.0-1' }}/{{
                          weights[criterion]
                        }}</span
                      >
                    </div>
                  }
                </td>
                <td>{{ suggestion.distance_to_dock ?? '-' }}</td>
                <td>
                  <button nz-button nzSize="small" (click)="choose(suggestion)">
                    {{ 'WMSENT.UI.putaway.choose' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="hint">
                  {{ 'WMSENT.UI.putaway.noSuggestions' | translate }}
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      @if (chosen(); as target) {
        <nz-card [nzTitle]="'WMSENT.UI.putaway.step3' | translate" style="margin-bottom: 16px">
          <p>
            {{
              'WMSENT.UI.putaway.confirmText'
                | translate: { bin: target.full_path_code ?? target.code }
            }}
          </p>
          <div class="form-grid">
            <div class="field">
              <label for="we-put-source">{{ 'WMSENT.UI.putaway.scanSource' | translate }}</label>
              <input
                id="we-put-source"
                nz-input
                autocomplete="off"
                [ngModel]="sourceScan()"
                (ngModelChange)="sourceScan.set($event)"
              />
              <span class="hint">{{ current.bin?.barcode }}</span>
            </div>
            <div class="field">
              <label for="we-put-dest">{{ 'WMSENT.UI.putaway.scanDestination' | translate }}</label>
              <input
                id="we-put-dest"
                nz-input
                autocomplete="off"
                [ngModel]="destinationScan()"
                (ngModelChange)="destinationScan.set($event)"
                (keydown.enter)="confirm()"
              />
            </div>
          </div>
          <div style="margin-top: 12px">
            <button nz-button nzType="primary" (click)="confirm()" [disabled]="store.busy()">
              <i class="fa-solid fa-check" aria-hidden="true"></i>
              {{ 'WMSENT.UI.putaway.confirm' | translate }}
            </button>
          </div>
        </nz-card>
      }
    }

    <nz-card [nzTitle]="'WMSENT.UI.putaway.relatedWork' | translate">
      <div class="toolbar" style="margin-bottom: 0">
        <a nz-button routerLink="/wms/tasks">{{ 'WMSENT.UI.putaway.openTasks' | translate }}</a>
        <a nz-button routerLink="/inventory/replenishment">{{
          'WMSENT.UI.putaway.replenishment' | translate
        }}</a>
        <a nz-button routerLink="/wms/slotting">{{ 'WMSENT.UI.putaway.slotting' | translate }}</a>
      </div>
    </nz-card>
  `,
})
export class PutawayWorkbenchComponent implements OnInit {
  protected readonly store = inject(WeLoadUnitStore);
  private readonly lookups = inject(WeLookupStore);

  protected readonly criteria = ['velocity', 'capacity', 'consolidation', 'distance'] as const;
  protected readonly weights = WEIGHTS;

  protected readonly unitScan = signal('');
  protected readonly sourceScan = signal('');
  protected readonly destinationScan = signal('');
  protected readonly chosen = signal<WePutawaySuggestion | null>(null);
  protected readonly feedback = signal<{
    type: 'error' | 'warning' | 'success';
    key: string;
  } | null>(null);

  protected readonly unit = computed(() => this.store.selected());
  protected readonly statusColor = computed(() =>
    loadUnitStatusColor(this.unit()?.status ?? 'created'),
  );
  protected readonly statusIcon = computed(() =>
    loadUnitStatusIcon(this.unit()?.status ?? 'created'),
  );

  ngOnInit(): void {
    void this.lookups.load();
  }

  protected trim(value: string | null | undefined): string {
    return trimQuantity(value);
  }

  protected percent(suggestion: WePutawaySuggestion, criterion: keyof WePutawayBreakdown): number {
    return scorePercent(suggestion.breakdown[criterion], WEIGHTS[criterion]);
  }

  protected async findUnit(): Promise<void> {
    this.chosen.set(null);
    this.feedback.set(null);
    const code = normalizeScan(this.unitScan());
    if (code === '') {
      return;
    }
    await this.store.list({ search: code, per_page: 5 });
    const match =
      this.store.units().find((unit) => sameCode(code, unit.sscc) || sameCode(code, unit.lpn)) ??
      this.store.units()[0];
    if (match === undefined) {
      this.feedback.set({ type: 'warning', key: 'WMSENT.UI.putaway.unitNotFound' });
      await this.store.select(null);
      return;
    }
    await this.store.select(match);
    await this.store.loadSuggestions(match.id);
  }

  protected choose(suggestion: WePutawaySuggestion): void {
    this.chosen.set(suggestion);
    this.sourceScan.set('');
    this.destinationScan.set('');
  }

  protected async confirm(): Promise<void> {
    const unit = this.unit();
    const target = this.chosen();
    if (unit === null || target === null) {
      return;
    }
    // The destination scan is checked against the barcode of the chosen bin by the screen, the source by the API.
    await this.lookups.loadBins(unit.warehouse_id);
    const bin = this.lookups.bins().find((option) => option.id === target.bin_id);
    const scanned = this.destinationScan().trim();
    if (!sameCode(scanned, bin?.barcode) && !sameCode(scanned, target.code)) {
      this.feedback.set({ type: 'error', key: 'WMSENT.UI.putaway.destinationMismatch' });
      return;
    }
    const moved = await this.store.move(
      unit.id,
      target.bin_id,
      this.sourceScan().trim() || undefined,
    );
    if (moved !== null) {
      this.chosen.set(null);
      this.feedback.set({ type: 'success', key: 'WMSENT.UI.units.moved' });
      await this.store.loadSuggestions(moved.id);
    }
  }
}
