import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { DAIRY_CHEESE_TYPES, DairyCheeseType, DairyCurvePoint, DairyWeightLossCurve } from '@core';
import { TranslatePipe } from '@shared';
import { CellarStore } from './cellar.store';
import { curveLossAt, enumKey, toNumber } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { TrendChartComponent } from './trend-chart.component';

/** Ages (months) the comparison table of the curves shows: the usual 12, 24 and 36 month stock groups and the ends. */
const COMPARISON_AGES = [3, 6, 12, 18, 24, 30, 36];

/**
 * Physiological weight loss curves (Mod 298) per cheese type: the loss in percent of the initial weight by age in months.
 * They drive the theoretical weight of every wheel, so the inventory weight follows the ageing without touching the wheel count.
 */
@Component({
  selector: 'app-dairy-curves-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TrendChartComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
  ],
  template: `
    <nz-card [nzTitle]="'DAIRY.CURVES.TITLE' | translate" nzSize="small" [nzExtra]="extra">
      <nz-table #curveTable nzSize="small" [nzData]="store.curves()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.NAME' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</th>
            @for (age of ages; track age) {
              <th>{{ age }} {{ 'DAIRY.CURVES.MONTHS_SHORT' | translate }}</th>
            }
            <th>{{ 'DAIRY.CURVES.SHAPE' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (curve of curveTable.data; track curve.id) {
            <tr>
              <td>{{ curve.name }}</td>
              <td>{{ enumKey('cheese_type', curve.cheese_type) | translate }}</td>
              @for (age of ages; track age) {
                <td>{{ lossAt(curve, age) | number: '1.1-2' }} %</td>
              }
              <td class="shape">
                <app-dairy-trend-chart
                  [values]="shape(curve)"
                  color="#d48806"
                ></app-dairy-trend-chart>
              </td>
              <td>
                @if (canWrite()) {
                  <button nz-button nzType="link" (click)="edit(curve)">
                    {{ 'DAIRY.ACTION.EDIT' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
    <ng-template #extra>
      @if (canWrite()) {
        <button nz-button nzType="primary" nzSize="small" (click)="create()">
          {{ 'DAIRY.CURVES.NEW' | translate }}
        </button>
      }
    </ng-template>

    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'DAIRY.CURVES.EDITOR' | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!valid()"
      [nzOkLoading]="store.saving()"
      nzWidth="640px"
      (nzOnCancel)="open.set(false)"
      (nzOnOk)="save()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-cv-name">
            <span>{{ 'DAIRY.FIELD.NAME' | translate }}</span>
            <input
              nz-input
              id="dairy-cv-name"
              [ngModel]="name()"
              (ngModelChange)="name.set($event)"
            />
          </label>
          <label class="field" for="dairy-cv-type">
            <span>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</span>
            <nz-select
              nzId="dairy-cv-type"
              [ngModel]="cheeseType()"
              (ngModelChange)="cheeseType.set($event)"
            >
              @for (type of cheeseTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="enumKey('cheese_type', type) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
        <nz-table #pointTable nzSize="small" [nzData]="points()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'DAIRY.FIELD.AGE_MONTHS' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.LOSS_PCT' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (point of pointTable.data; track $index; let index = $index) {
              <tr>
                <td>
                  <nz-input-number
                    [nzMin]="0"
                    [nzStep]="1"
                    [ngModel]="point.age_months"
                    (ngModelChange)="setPoint(index, { age_months: $event ?? 0 })"
                  ></nz-input-number>
                </td>
                <td>
                  <nz-input-number
                    [nzMin]="0"
                    [nzMax]="100"
                    [nzStep]="0.1"
                    [ngModel]="num(point.loss_pct)"
                    (ngModelChange)="setPoint(index, { loss_pct: $event ?? 0 })"
                  ></nz-input-number>
                </td>
                <td>
                  <button nz-button nzType="link" nzDanger (click)="removePoint(index)">
                    {{ 'DAIRY.ACTION.REMOVE' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <button nz-button class="add" (click)="addPoint()">
          {{ 'DAIRY.CURVES.ADD_POINT' | translate }}
        </button>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .shape {
      min-width: 120px;
    }

    .add {
      margin-top: 8px;
    }
  `,
})
export class CurvesPanelComponent {
  readonly canWrite = input.required<boolean>();

  readonly store = inject(CellarStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly ages = COMPARISON_AGES;
  protected readonly cheeseTypes = DAIRY_CHEESE_TYPES;
  protected readonly open = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly name = signal('');
  protected readonly cheeseType = signal<DairyCheeseType>('generic');
  protected readonly points = signal<DairyCurvePoint[]>([]);

  protected readonly valid = computed(() => this.name().trim() !== '' && this.points().length >= 2);

  protected enumKey(group: string, value: string): string {
    return enumKey(group, value);
  }

  protected num(value: string | number): number | null {
    return toNumber(value);
  }

  protected lossAt(curve: DairyWeightLossCurve, age: number): number {
    return curveLossAt(curve.points, age);
  }

  protected shape(curve: DairyWeightLossCurve): number[] {
    return [...curve.points]
      .sort((a, b) => a.age_months - b.age_months)
      .map((point) => toNumber(point.loss_pct) ?? 0);
  }

  protected create(): void {
    this.editingId.set(null);
    this.name.set('');
    this.cheeseType.set('generic');
    this.points.set([
      { age_months: 0, loss_pct: 0 },
      { age_months: 12, loss_pct: 5 },
    ]);
    this.open.set(true);
  }

  protected edit(curve: DairyWeightLossCurve): void {
    this.editingId.set(curve.id);
    this.name.set(curve.name);
    this.cheeseType.set(curve.cheese_type);
    this.points.set(curve.points.map((point) => ({ ...point })));
    this.open.set(true);
  }

  protected setPoint(index: number, change: Partial<DairyCurvePoint>): void {
    this.points.update((list) =>
      list.map((point, position) => (position === index ? { ...point, ...change } : point)),
    );
  }

  protected addPoint(): void {
    const last = this.points()[this.points().length - 1];
    this.points.update((list) => [
      ...list,
      { age_months: (last?.age_months ?? 0) + 6, loss_pct: toNumber(last?.loss_pct) ?? 0 },
    ]);
  }

  protected removePoint(index: number): void {
    this.points.update((list) => list.filter((_, position) => position !== index));
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.saveCurve(this.editingId(), {
      cheese_type: this.cheeseType(),
      name: this.name().trim(),
      points: [...this.points()].sort((a, b) => a.age_months - b.age_months),
    });
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.open.set(false);
    }
  }
}
