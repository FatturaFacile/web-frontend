import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EamEnumPipe, EamEventsService } from './eam-catalog.service';
import { EamAssetSelectComponent } from './eam-selects.component';
import { EamSpareFormComponent } from './eam-spare-form.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EamCriticalSpare, EamSpareHealth } from './eam.models';
import { EamSparesStore } from './eam.stores';
import { activeFilters, spareHealthColor, stockBar } from './eam.util';

interface Feedback {
  type: 'success' | 'error';
  text: string;
}

/** MRO critical spares monitor: stock against the minimum threshold, reserved / available quantities, health and reorder status. */
@Component({
  selector: 'app-eam-spares',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    EamAssetSelectComponent,
    EamEnumPipe,
    EamSpareFormComponent,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EamSparesStore],
  styleUrl: './eam.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EAM_SPARES' | translate"
      [subtitle]="'EAM.UI.spares_hint' | eamT"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-spare"
        (click)="openForm(null)"
      >
        {{ 'EAM.UI.new_spare' | eamT }}
      </button>
    </app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="message.type"
        [nzMessage]="message.text"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('EAM.UI.load_error' | eamT)"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
        <app-eam-asset-select
          testId="spares-asset"
          [value]="assetId()"
          (valueChange)="assetId.set($event); apply()"
        />
      </div>
      <label class="field">
        <span>{{ 'EAM.UI.col_health' | eamT }}</span>
        <nz-select
          nzAllowClear
          data-test="spares-health"
          [ngModel]="health()"
          (ngModelChange)="health.set($event); apply()"
        >
          @for (value of healths; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'spareHealth'"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'EAM.UI.only_low' | eamT }}</span>
        <nz-switch
          data-test="spares-only-low"
          [ngModel]="onlyLow()"
          (ngModelChange)="onlyLow.set($event); apply()"
        />
      </label>
      <p class="hint">
        {{ 'EAM.UI.spares_summary' | eamT: { out: store.outCount(), low: store.lowCount() } }}
      </p>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        [nzFrontPagination]="false"
        data-test="spares-table"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? store.items().length"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzNoResult]="'EAM.UI.empty' | eamT"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th>{{ 'EAM.UI.col_asset' | eamT }}</th>
            <th>{{ 'EAM.UI.col_item' | eamT }}</th>
            <th>{{ 'EAM.UI.col_stock' | eamT }}</th>
            <th class="num">{{ 'EAM.UI.min_stock' | eamT }}</th>
            <th class="num">{{ 'EAM.UI.reserved_qty' | eamT }}</th>
            <th class="num">{{ 'EAM.UI.available_qty' | eamT }}</th>
            <th class="num">{{ 'EAM.UI.lead_time_days' | eamT }}</th>
            <th>{{ 'EAM.UI.col_health' | eamT }}</th>
            <th>{{ 'EAM.UI.reorder_status' | eamT }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (spare of store.items(); track spare.id) {
            <tr [attr.data-test]="'spare-' + spare.id">
              <td>{{ spare.asset_code }} — {{ spare.asset_name }}</td>
              <td>
                {{ spare.sku ? spare.sku + ' — ' : '' }}{{ spare.item_name }}
                @if (spare.is_critical_spare) {
                  <nz-tag nzColor="red">{{ 'EAM.UI.critical_spare' | eamT }}</nz-tag>
                }
              </td>
              <td>
                <div
                  class="stock-bar"
                  role="img"
                  [attr.aria-label]="
                    'EAM.UI.stock_bar_label'
                      | eamT: { onHand: spare.on_hand, min: spare.min_stock_threshold }
                  "
                  [attr.data-test]="'stock-bar-' + spare.id"
                >
                  <div
                    class="fill"
                    [class]="'fill ' + spare.health"
                    [style.width.%]="bar(spare).fill"
                  ></div>
                  <div class="marker" [style.left.%]="bar(spare).marker"></div>
                </div>
                <span class="hint">{{ spare.on_hand | number: '1.0-2' }}</span>
              </td>
              <td class="num">{{ spare.min_stock_threshold | number: '1.0-2' }}</td>
              <td class="num">{{ spare.reserved_qty | number: '1.0-2' }}</td>
              <td class="num">{{ spare.available_qty | number: '1.0-2' }}</td>
              <td class="num">{{ spare.lead_time_days }}</td>
              <td>
                <nz-tag [nzColor]="healthTone(spare.health)">{{
                  spare.health | eamEnum: 'spareHealth'
                }}</nz-tag>
              </td>
              <td>
                @if (spare.reorder_status !== 'none') {
                  <nz-tag [nzColor]="spare.reorder_status === 'ordered' ? 'blue' : 'orange'">{{
                    'EAM.UI.reorder_' + spare.reorder_status | eamT
                  }}</nz-tag>
                } @else {
                  —
                }
              </td>
              <td>
                <span class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="edit-spare"
                    (click)="openForm(spare)"
                  >
                    {{ 'EAM.UI.edit' | eamT }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="delete-spare"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'EAM.UI.delete_confirm' | eamT"
                    (nzOnConfirm)="remove(spare)"
                  >
                    {{ 'EAM.UI.delete' | eamT }}
                  </button>
                </span>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-eam-spare-form [(visible)]="formVisible" [spare]="editing()" (saved)="onSaved()" />
  `,
})
export class EamSparesComponent {
  protected readonly store = inject(EamSparesStore);
  private readonly events = inject(EamEventsService);
  private readonly texts = inject(EamTranslationService);

  protected readonly healths: readonly EamSpareHealth[] = ['ok', 'low', 'out'];
  protected readonly assetId = signal<string | null>(null);
  protected readonly health = signal<EamSpareHealth | null>(null);
  protected readonly onlyLow = signal(false);
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly formVisible = signal(false);
  protected readonly editing = signal<EamCriticalSpare | null>(null);

  constructor() {
    effect(() => {
      this.events.changes();
      untracked(() => void this.apply());
    });
  }

  protected apply(): Promise<void> {
    return this.store.load(
      activeFilters({
        asset_id: this.assetId() ?? undefined,
        health: this.health() ?? undefined,
        only_low: this.onlyLow() ? (1 as const) : undefined,
      }),
    );
  }

  protected page(page: number): void {
    void this.store.load({ ...this.store.filters(), page });
  }

  protected openForm(spare: EamCriticalSpare | null): void {
    this.editing.set(spare);
    this.formVisible.set(true);
  }

  protected onSaved(): void {
    this.feedback.set({ type: 'success', text: this.texts.t('EAM.UI.spare_saved') });
  }

  protected async remove(spare: EamCriticalSpare): Promise<void> {
    const outcome = await this.store.remove(spare.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', text: this.texts.t('EAM.UI.spare_deleted') }
        : { type: 'error', text: outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error') },
    );
  }

  protected healthTone = spareHealthColor;
  protected bar = stockBar;
}
