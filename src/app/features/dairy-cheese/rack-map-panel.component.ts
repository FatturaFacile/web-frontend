import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { DairyBatchCareScope, DairyRack, DairyRackCellWheel } from '@core';
import { TranslatePipe } from '@shared';
import { BatchCareModalComponent } from './batch-care-modal.component';
import { CellarStore } from './cellar.store';
import { AGE_BAND_COLORS, cellColor, sharePct, TargetOption } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';

interface RoomView {
  room: string;
  racks: { rack: DairyRack; slots: (DairyRackCellWheel | null)[]; percent: number }[];
}

/**
 * Visual rack map of the aging rooms (Mod 298): per room the wooden racks and shelves as grids of slots, one square per wheel
 * colored by age (red outline when a care is overdue, red fill for a recalled wheel), the occupancy of every shelf and a shortcut
 * to record a care operation for the whole shelf or rack.
 */
@Component({
  selector: 'app-dairy-rack-map-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    BatchCareModalComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzTooltipModule,
  ],
  template: `
    <div class="legend">
      <strong>{{ 'DAIRY.CELLAR.LEGEND' | translate }}:</strong>
      @for (band of bands; track band.key) {
        <span class="key"
          ><i class="swatch" [style.background]="band.color"></i>{{ band.key | translate }}</span
        >
      }
      <span class="key"
        ><i class="swatch overdue"></i>{{ 'DAIRY.CELLAR.LEGEND_OVERDUE' | translate }}</span
      >
      <span class="key"
        ><i class="swatch" style="background: #ff4d4f"></i
        >{{ 'DAIRY.CELLAR.LEGEND_RECALLED' | translate }}</span
      >
      <span class="key"
        ><i class="swatch" style="background: #f0f0f0"></i
        >{{ 'DAIRY.CELLAR.LEGEND_EMPTY' | translate }}</span
      >
    </div>

    @if (store.overdueCount() > 0) {
      <nz-alert
        class="gap"
        nzType="warning"
        nzShowIcon
        [nzMessage]="'DAIRY.CELLAR.OVERDUE_ALERT' | translate: { count: store.overdueCount() }"
      ></nz-alert>
    }

    @for (room of rooms(); track room.room) {
      <nz-card class="room" [nzTitle]="room.room" nzSize="small">
        @for (entry of room.racks; track entry.rack.id) {
          <div class="rack">
            <div class="rack-head">
              <strong>{{ entry.rack.rack }} / {{ entry.rack.shelf }}</strong>
              <span class="sub">
                {{ entry.rack.occupied_wheels }} / {{ entry.rack.capacity_wheels }}
                {{ 'DAIRY.KPI.WHEELS' | translate }}
              </span>
              @if (entry.rack.overdue_care_count > 0) {
                <span class="overdue-tag">{{
                  'DAIRY.CELLAR.OVERDUE_COUNT' | translate: { count: entry.rack.overdue_care_count }
                }}</span>
              }
              <nz-progress
                class="bar"
                [nzPercent]="entry.percent"
                nzSize="small"
                [nzShowInfo]="false"
              ></nz-progress>
              @if (canWrite()) {
                <button nz-button nzSize="small" (click)="openCare(entry.rack.id, 'shelf')">
                  {{ 'DAIRY.CELLAR.CARE_SHELF' | translate }}
                </button>
                <button nz-button nzSize="small" (click)="openCare(entry.rack.id, 'rack')">
                  {{ 'DAIRY.CELLAR.CARE_RACK' | translate }}
                </button>
              }
            </div>
            <div class="slots">
              @for (slot of entry.slots; track $index) {
                @if (slot) {
                  <span
                    class="slot"
                    [class.overdue]="slot.overdue"
                    [style.background]="color(slot)"
                    nz-tooltip
                    [nzTooltipTitle]="tip(slot)"
                  ></span>
                } @else {
                  <span class="slot empty"></span>
                }
              }
            </div>
          </div>
        }
      </nz-card>
    } @empty {
      <nz-empty [nzNotFoundContent]="'DAIRY.CELLAR.NO_RACKS' | translate"></nz-empty>
    }

    @if (canWrite()) {
      <button nz-button class="gap" (click)="openRackForm()">
        {{ 'DAIRY.CELLAR.NEW_RACK' | translate }}
      </button>
    }

    <app-dairy-batch-care-modal
      [open]="careOpen()"
      [presetScope]="careScope()"
      [presetTarget]="careTarget()"
      [rackOptions]="rackOptions()"
      [shelfOptions]="rackOptions()"
      [batchOptions]="batchOptions()"
      (closed)="careOpen.set(false)"
    ></app-dairy-batch-care-modal>

    <nz-modal
      [nzVisible]="rackFormOpen()"
      [nzTitle]="'DAIRY.CELLAR.NEW_RACK' | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!rackValid()"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="rackFormOpen.set(false)"
      (nzOnOk)="saveRack()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-rk-room"
            ><span>{{ 'DAIRY.FIELD.ROOM' | translate }}</span
            ><input
              nz-input
              id="dairy-rk-room"
              [ngModel]="room()"
              (ngModelChange)="room.set($event)"
          /></label>
          <label class="field" for="dairy-rk-rack"
            ><span>{{ 'DAIRY.FIELD.RACK' | translate }}</span
            ><input
              nz-input
              id="dairy-rk-rack"
              [ngModel]="rack()"
              (ngModelChange)="rack.set($event)"
          /></label>
          <label class="field" for="dairy-rk-shelf"
            ><span>{{ 'DAIRY.FIELD.SHELF' | translate }}</span
            ><input
              nz-input
              id="dairy-rk-shelf"
              [ngModel]="shelf()"
              (ngModelChange)="shelf.set($event)"
          /></label>
          <label class="field" for="dairy-rk-level"
            ><span>{{ 'DAIRY.FIELD.LEVEL' | translate }}</span
            ><nz-input-number
              nzId="dairy-rk-level"
              [nzMin]="0"
              [ngModel]="level()"
              (ngModelChange)="level.set($event)"
            ></nz-input-number
          ></label>
          <label class="field" for="dairy-rk-cap"
            ><span>{{ 'DAIRY.FIELD.CAPACITY_WHEELS' | translate }}</span
            ><nz-input-number
              nzId="dairy-rk-cap"
              [nzMin]="1"
              [ngModel]="capacity()"
              (ngModelChange)="capacity.set($event)"
            ></nz-input-number
          ></label>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      margin-bottom: 12px;
      font-size: 12px;
    }

    .key {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .swatch {
      display: inline-block;
      width: 14px;
      height: 14px;
      border-radius: 3px;
      border: 1px solid #d9d9d9;
    }

    .swatch.overdue {
      background: #fff;
      border: 2px solid #f5222d;
    }

    .gap {
      margin-top: 12px;
    }

    .room {
      margin-top: 12px;
    }

    .rack {
      margin-bottom: 12px;
    }

    .rack-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 6px;
    }

    .bar {
      width: 140px;
    }

    .sub {
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }

    .overdue-tag {
      font-size: 12px;
      color: #f5222d;
    }

    .slots {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
    }

    .slot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1px solid #d9d9d9;
      box-sizing: border-box;
    }

    .slot.empty {
      background: #fafafa;
      border-style: dashed;
    }

    .slot.overdue {
      border: 2px solid #f5222d;
    }

    .form {
      display: grid;
      gap: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
  `,
})
export class RackMapPanelComponent {
  readonly canWrite = input.required<boolean>();
  /** Choices of the vat batches for the batch care dialog. */
  readonly batchOptions = input<TargetOption[]>([]);

  readonly store = inject(CellarStore);
  private readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly bands = [
    { key: 'DAIRY.CELLAR.AGE_YOUNG', color: AGE_BAND_COLORS.young },
    { key: 'DAIRY.CELLAR.AGE_MID', color: AGE_BAND_COLORS.mid },
    { key: 'DAIRY.CELLAR.AGE_MATURE', color: AGE_BAND_COLORS.mature },
    { key: 'DAIRY.CELLAR.AGE_OLD', color: AGE_BAND_COLORS.old },
    { key: 'DAIRY.CELLAR.AGE_EXTRA', color: AGE_BAND_COLORS.extra },
  ];

  protected readonly careOpen = signal(false);
  protected readonly careScope = signal<DairyBatchCareScope>('shelf');
  protected readonly careTarget = signal<string | null>(null);

  protected readonly rackFormOpen = signal(false);
  protected readonly room = signal('');
  protected readonly rack = signal('');
  protected readonly shelf = signal('');
  protected readonly level = signal<number | null>(null);
  protected readonly capacity = signal<number | null>(null);
  protected readonly rackValid = computed(
    () =>
      this.room().trim() !== '' &&
      this.rack().trim() !== '' &&
      this.shelf().trim() !== '' &&
      (this.capacity() ?? 0) > 0,
  );

  protected readonly rackOptions = computed<TargetOption[]>(() =>
    this.store
      .racks()
      .map((rack) => ({ id: rack.id, label: `${rack.room} / ${rack.rack} / ${rack.shelf}` })),
  );

  protected readonly rooms = computed<RoomView[]>(() => {
    const byRack = this.store.cellsByRack();
    const rooms = new Map<string, RoomView>();
    for (const rack of this.store.racks()) {
      const wheels = byRack.get(rack.id) ?? [];
      const slots: (DairyRackCellWheel | null)[] = Array.from(
        { length: Math.max(rack.capacity_wheels, wheels.length) },
        (_, index) => wheels[index] ?? null,
      );
      const view = rooms.get(rack.room) ?? { room: rack.room, racks: [] };
      view.racks.push({
        rack,
        slots,
        percent: Math.min(100, Math.round(sharePct(rack.occupied_wheels, rack.capacity_wheels))),
      });
      rooms.set(rack.room, view);
    }
    return [...rooms.values()];
  });

  protected color(wheel: DairyRackCellWheel): string {
    return cellColor(wheel);
  }

  protected tip(wheel: DairyRackCellWheel): string {
    return `${wheel.serial} · ${wheel.vat_batch_code} · ${wheel.age_months}`;
  }

  protected openCare(rackId: string, scope: DairyBatchCareScope): void {
    this.careScope.set(scope);
    this.careTarget.set(rackId);
    this.careOpen.set(true);
  }

  protected openRackForm(): void {
    this.room.set('');
    this.rack.set('');
    this.shelf.set('');
    this.level.set(null);
    this.capacity.set(null);
    this.rackFormOpen.set(true);
  }

  protected async saveRack(): Promise<void> {
    const outcome = await this.store.saveRack(null, {
      room: this.room().trim(),
      rack: this.rack().trim(),
      shelf: this.shelf().trim(),
      level: this.level(),
      capacity_wheels: this.capacity() ?? 0,
    });
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.rackFormOpen.set(false);
      await this.lookups.load(true);
    }
  }
}
