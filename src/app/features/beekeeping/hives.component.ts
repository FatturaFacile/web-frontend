import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BE_HIVE_STATUSES, BeHive, PermissionsService, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import {
  alertColor,
  alertKey,
  BEEKEEPING_MODULE,
  hiveStatusColor,
  QUEEN_COLOR_HEX,
  saveFile,
} from './beekeeping.util';
import { HiveDrawerComponent } from './hive-drawer.component';
import { InspectionModeComponent } from './inspection-mode.component';

/**
 * Hive and nucleus registry (Mod 296): queen year with the marking colour, colony strength, swarming and queenless alerts
 * and the varroa withdrawal lock of each hive. Hives are selected to inspect them (glove mode) or to print their QR labels.
 */
@Component({
  selector: 'app-bee-hives',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    HiveDrawerComponent,
    InspectionModeComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [BeekeepingStore],
  styles: [BEEKEEPING_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BEEKEEPING_HIVES' | translate"></app-page-header>

    <div class="toolbar">
      <label class="field" for="bee-hv-filter-apiary">
        <span>{{ 'beekeeping.field.apiary' | translate }}</span>
        <nz-select
          nzId="bee-hv-filter-apiary"
          nzAllowClear
          [nzPlaceHolder]="'beekeeping.action.all' | translate"
          [ngModel]="store.hiveFilterApiaryId()"
          (ngModelChange)="store.loadHives($event ?? null)"
        >
          @for (option of store.apiaryOptions(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="bee-hv-filter-status">
        <span>{{ 'beekeeping.field.status' | translate }}</span>
        <nz-select
          nzId="bee-hv-filter-status"
          nzAllowClear
          [nzPlaceHolder]="'beekeeping.action.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null)"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'beekeeping.hiveStatus.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      @if (canWrite) {
        <button nz-button nzType="primary" type="button" (click)="openNew()">
          {{ 'beekeeping.hive.new' | translate }}
        </button>
        <button
          nz-button
          type="button"
          [disabled]="selectedHives().length === 0"
          (click)="inspecting.set(true)"
        >
          {{ 'beekeeping.inspection.start' | translate: { count: selectedHives().length } }}
        </button>
      }
      <button nz-button type="button" [nzLoading]="store.saving()" (click)="downloadQr()">
        {{ 'beekeeping.hive.qrSheet' | translate }}
      </button>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (store.lockedHives().length > 0) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        [nzMessage]="
          'beekeeping.hive.lockBanner' | translate: { count: store.lockedHives().length }
        "
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table #table nzSize="small" [nzData]="visibleHives()" [nzPageSize]="25">
        <thead>
          <tr>
            <th scope="col"></th>
            <th scope="col">{{ 'beekeeping.field.code' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.apiary' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.hiveType' | translate }}</th>
            <th scope="col">{{ 'beekeeping.column.queen' | translate }}</th>
            <th scope="col">{{ 'beekeeping.column.frames' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.supers' | translate }}</th>
            <th scope="col">{{ 'beekeeping.field.strength' | translate }}</th>
            <th scope="col">{{ 'beekeeping.column.status' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (hive of table.data; track hive.id) {
            <tr tabindex="0" (keydown.enter)="open(hive)">
              <td>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label
                  nz-checkbox
                  [ngModel]="isSelected(hive.id)"
                  (ngModelChange)="toggle(hive.id, $event)"
                  [attr.aria-label]="hive.code"
                ></label>
              </td>
              <th scope="row">
                <a tabindex="0" (click)="open(hive)" (keydown.enter)="open(hive)">{{ hive.code }}</a>
              </th>
              <td>{{ hive.apiary?.code }}</td>
              <td>{{ 'beekeeping.hiveType.' + hive.hive_type | translate }}</td>
              <td>
                @if (hive.queen_marking_color; as color) {
                  <i class="queen-dot" [style.background]="colorHex(color)"></i
                  >{{ hive.queen_year }}
                } @else {
                  —
                }
                @if (hive.queen_clipped) {
                  <nz-tag>{{ 'beekeeping.field.clipped' | translate }}</nz-tag>
                }
              </td>
              <td>{{ hive.brood_frames }} / {{ hive.store_frames }}</td>
              <td>{{ hive.supers_count }}</td>
              <td>{{ hive.strength_score }}/5</td>
              <td>
                <nz-tag [nzColor]="statusColor(hive.status)">{{
                  'beekeeping.hiveStatus.' + hive.status | translate
                }}</nz-tag>
                @for (code of hive.alerts; track code) {
                  <nz-tag [nzColor]="alertColor(code)">{{ alertKey(code) | translate }}</nz-tag>
                }
                @if (hive.withdrawal_lock; as lock) {
                  <nz-tag class="lock-badge" nzColor="red">
                    🔒 {{ 'beekeeping.badge.lockedUntil' | translate: { until: lock.until } }}
                  </nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!store.loading() && visibleHives().length === 0) {
        <nz-empty [nzNotFoundContent]="'beekeeping.hive.empty' | translate"></nz-empty>
      }
    </nz-spin>

    <app-bee-hive-drawer
      [visible]="drawerOpen()"
      [hive]="selected()"
      [defaultApiaryId]="store.hiveFilterApiaryId()"
      (closed)="drawerOpen.set(false)"
    ></app-bee-hive-drawer>
    <app-bee-inspection-mode
      [visible]="inspecting()"
      [hives]="selectedHives()"
      (closed)="closeInspection()"
    ></app-bee-inspection-mode>
  `,
})
export class HivesComponent implements OnInit {
  readonly store = inject(BeekeepingStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  readonly canWrite = inject(PermissionsService).canWrite(BEEKEEPING_MODULE);

  readonly statuses = BE_HIVE_STATUSES;
  readonly status = signal<string | null>(null);
  readonly selectedIds = signal<ReadonlySet<string>>(new Set());
  readonly drawerOpen = signal(false);
  readonly selected = signal<BeHive | null>(null);
  readonly inspecting = signal(false);

  readonly visibleHives = computed(() => {
    const status = this.status();
    return status === null
      ? this.store.hives()
      : this.store.hives().filter((hive) => hive.status === status);
  });
  readonly selectedHives = computed(() =>
    this.store.hives().filter((hive) => this.selectedIds().has(hive.id)),
  );

  readonly alertColor = alertColor;
  readonly alertKey = alertKey;
  readonly statusColor = hiveStatusColor;

  ngOnInit(): void {
    void this.store.loadLookups();
    void this.store.loadApiaries();
    void this.store.loadHives(null);
  }

  colorHex(color: keyof typeof QUEEN_COLOR_HEX): string {
    return QUEEN_COLOR_HEX[color];
  }

  isSelected(id: string): boolean {
    return this.selectedIds().has(id);
  }

  toggle(id: string, checked: boolean): void {
    this.selectedIds.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  openNew(): void {
    this.selected.set(null);
    this.drawerOpen.set(true);
  }

  open(hive: BeHive): void {
    this.selected.set(hive);
    this.drawerOpen.set(true);
  }

  closeInspection(): void {
    this.inspecting.set(false);
    this.selectedIds.set(new Set());
  }

  async downloadQr(): Promise<void> {
    const result = await this.store.downloadQrSheet(
      this.store.hiveFilterApiaryId(),
      this.i18n.currentLanguage(),
    );
    if (result.ok && result.value) {
      saveFile(result.value, 'hive-qr-sheet.pdf');
    } else {
      this.message.error(this.i18n.instant(result.errorKey ?? 'beekeeping.error.generic'));
    }
  }
}
