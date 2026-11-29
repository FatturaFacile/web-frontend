import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OM_BOTTLE_FORMATS,
  OM_TANK_MATERIALS,
  OmBottleFormat,
  OmTank,
  OmTankMaterial,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OliveTankStore } from './olive-mill.stores';
import {
  blendOutcome,
  bottlingLiters,
  categoryColor,
  fillColor,
  fillStatus,
  groupByZone,
  OLIVE_MILL_MODULE,
  OmOutcome,
  toNumber,
} from './olive-mill.util';

type TankAction = 'transfer' | 'package' | 'adjust' | 'tank';

/**
 * Synoptic map of the stainless steel tanks: fill level, oil category and origin, capacity against stock, the lots in the tank and the quick actions:
 * transfer / blend (with the category compatibility check and the downgrade warning), bottling with the packaging lot, natural loss rectification
 * (R01) and the tank master data.
 */
@Component({
  selector: 'app-olive-mill-tanks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [OliveTankStore],
  styleUrl: './olive-mill.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OLIVE_MILL_TANKS' | translate"
      [subtitle]="'oliveMill.section.tanksSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (notice(); as text) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        nzCloseable
        [nzMessage]="text | translate"
      ></nz-alert>
    }
    @if (failure(); as problem) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="problem.key | translate: problem.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <span class="spacer"></span>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-tank"
          (click)="openTank(null)"
        >
          {{ 'oliveMill.action.newTank' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @for (zone of zones(); track zone.zone) {
        <div class="zone-title">
          {{ zone.zone === '' ? ('oliveMill.label.noZone' | translate) : zone.zone }}
        </div>
        <div class="tank-grid">
          @for (tank of zone.tanks; track tank.id) {
            <nz-card
              class="tank-card"
              [class.inactive]="!tank.is_active"
              [attr.data-test]="'tank-' + tank.code"
              [nzTitle]="tank.code"
            >
              <div class="tank-card">
                <div class="badge-row">
                  @if (tank.category; as category) {
                    <nz-tag [nzColor]="color(category)">{{
                      'oliveMill.category.' + category | translate
                    }}</nz-tag>
                  } @else {
                    <nz-tag>{{ 'oliveMill.tag.empty' | translate }}</nz-tag>
                  }
                  @if (tank.origin_designation; as origin) {
                    <nz-tag>{{ 'oliveMill.origin.' + origin | translate }}</nz-tag>
                  }
                  @if (!tank.is_active) {
                    <nz-tag>{{ 'oliveMill.tag.inactive' | translate }}</nz-tag>
                  }
                </div>
                <nz-progress
                  [nzPercent]="tank.fill_percent"
                  [nzStatus]="status(tank.fill_percent)"
                  [nzStrokeColor]="fill(tank.fill_percent)"
                ></nz-progress>
                <span>
                  {{ num(tank.stock_kg) | number: '1.0-0' }} /
                  {{ num(tank.capacity_kg) | number: '1.0-0' }} kg ·
                  {{ num(tank.stock_l) | number: '1.0-0' }} /
                  {{ num(tank.capacity_l) | number: '1.0-0' }} L
                </span>
                @if (tank.temperature_c !== null) {
                  <small class="hint">{{ num(tank.temperature_c) | number: '1.0-1' }} °C</small>
                }
                @for (lot of lots(tank); track lot[0]) {
                  <small class="hint" [attr.data-test]="'lot-' + lot[0]"
                    >{{ lot[0] }}: {{ lot[1] | number: '1.0-3' }} kg</small
                  >
                }
                @if (canWrite && tank.is_active) {
                  <div class="badge-row">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'transfer-' + tank.code"
                      [disabled]="tank.category === null"
                      (click)="open('transfer', tank)"
                    >
                      {{ 'oliveMill.action.transfer' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'package-' + tank.code"
                      [disabled]="tank.category === null"
                      (click)="open('package', tank)"
                    >
                      {{ 'oliveMill.action.package' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'adjust-' + tank.code"
                      [disabled]="tank.category === null"
                      (click)="open('adjust', tank)"
                    >
                      {{ 'oliveMill.action.adjust' | translate }}
                    </button>
                    <button nz-button nzSize="small" type="button" (click)="openTank(tank)">
                      {{ 'oliveMill.action.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'oliveMill.action.confirmDelete' | translate"
                      (nzOnConfirm)="remove(tank)"
                    >
                      {{ 'oliveMill.action.delete' | translate }}
                    </button>
                  </div>
                }
              </div>
            </nz-card>
          }
        </div>
      } @empty {
        <nz-empty [nzNotFoundContent]="'oliveMill.empty.tanks' | translate"></nz-empty>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="action() !== null"
      nzPlacement="right"
      [nzWidth]="520"
      [nzTitle]="'oliveMill.section.tank.' + (action() ?? 'tank') | translate"
      (nzOnClose)="action.set(null)"
    >
      <ng-container *nzDrawerContent>
        @switch (action()) {
          @case ('transfer') {
            <form
              nz-form
              nzLayout="vertical"
              [formGroup]="transferForm"
              (ngSubmit)="submitTransfer()"
            >
              <p class="hint">{{ selected()?.code }}</p>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-tr-to">{{
                  'oliveMill.field.destinationTank' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-select nzId="om-tr-to" formControlName="to_tank_id">
                    @for (tank of others(); track tank.id) {
                      <nz-option [nzValue]="tank.id" [nzLabel]="tank.code"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-tr-kg">{{
                  'oliveMill.field.quantityKg' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-tr-kg"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="quantity_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-tr-date">{{
                  'oliveMill.field.operationDate' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-tr-date" type="date" formControlName="operation_date"
                /></nz-form-control>
              </nz-form-item>
              @switch (blend()) {
                @case ('downgrade') {
                  <nz-alert
                    data-test="blend-downgrade"
                    nzType="warning"
                    nzShowIcon
                    [nzMessage]="'oliveMill.alert.blendDowngrade' | translate"
                  ></nz-alert>
                }
                @case ('blocked') {
                  <nz-alert
                    data-test="blend-blocked"
                    nzType="error"
                    nzShowIcon
                    [nzMessage]="'oliveMill.alert.blendBlocked' | translate"
                  ></nz-alert>
                }
              }
              <div class="drawer-actions">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-transfer"
                  [disabled]="transferForm.invalid || blend() === 'blocked'"
                >
                  {{ 'oliveMill.action.transfer' | translate }}
                </button>
                <button nz-button type="button" (click)="action.set(null)">
                  {{ 'oliveMill.action.close' | translate }}
                </button>
              </div>
            </form>
          }
          @case ('package') {
            <form
              nz-form
              nzLayout="vertical"
              [formGroup]="packageForm"
              (ngSubmit)="submitPackage()"
            >
              <p class="hint">{{ selected()?.code }}</p>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-pk-format">{{
                  'oliveMill.field.bottleFormat' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-select nzId="om-pk-format" formControlName="bottle_format">
                    @for (value of formats; track value) {
                      <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-pk-count">{{
                  'oliveMill.field.bottleCount' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-pk-count"
                    type="number"
                    min="1"
                    formControlName="bottle_count"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-pk-lot">{{
                  'oliveMill.field.packageLot' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-pk-lot" formControlName="package_lot"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-pk-date">{{
                  'oliveMill.field.operationDate' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-pk-date" type="date" formControlName="operation_date"
                /></nz-form-control>
              </nz-form-item>
              <p data-test="package-liters">
                {{ 'oliveMill.label.totalLiters' | translate }}:
                <strong>{{ packageLiters() | number: '1.0-3' }} L</strong>
              </p>
              <div class="drawer-actions">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-package"
                  [disabled]="packageForm.invalid"
                >
                  {{ 'oliveMill.action.package' | translate }}
                </button>
                <button nz-button type="button" (click)="action.set(null)">
                  {{ 'oliveMill.action.close' | translate }}
                </button>
              </div>
            </form>
          }
          @case ('adjust') {
            <form nz-form nzLayout="vertical" [formGroup]="adjustForm" (ngSubmit)="submitAdjust()">
              <p class="hint">{{ selected()?.code }}</p>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-ad-kg">{{
                  'oliveMill.field.quantityKg' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-ad-kg"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="quantity_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-ad-reason">{{
                  'oliveMill.field.reason' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-ad-reason" formControlName="reason"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-ad-date">{{
                  'oliveMill.field.operationDate' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-ad-date" type="date" formControlName="operation_date"
                /></nz-form-control>
              </nz-form-item>
              <div class="drawer-actions">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-adjust"
                  [disabled]="adjustForm.invalid"
                >
                  {{ 'oliveMill.action.adjust' | translate }}
                </button>
                <button nz-button type="button" (click)="action.set(null)">
                  {{ 'oliveMill.action.close' | translate }}
                </button>
              </div>
            </form>
          }
          @case ('tank') {
            <form nz-form nzLayout="vertical" [formGroup]="tankForm" (ngSubmit)="submitTank()">
              <div class="form-grid">
                <nz-form-item>
                  <nz-form-label nzRequired nzFor="om-tk-code">{{
                    'oliveMill.field.tankCode' | translate
                  }}</nz-form-label>
                  <nz-form-control
                    ><input nz-input id="om-tk-code" formControlName="code"
                  /></nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzFor="om-tk-material">{{
                    'oliveMill.field.material' | translate
                  }}</nz-form-label>
                  <nz-form-control>
                    <nz-select nzId="om-tk-material" formControlName="material">
                      @for (value of materials; track value) {
                        <nz-option
                          [nzValue]="value"
                          [nzLabel]="'oliveMill.material.' + value | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item class="wide">
                  <nz-form-label nzFor="om-tk-desc">{{
                    'oliveMill.field.description' | translate
                  }}</nz-form-label>
                  <nz-form-control
                    ><input nz-input id="om-tk-desc" formControlName="description"
                  /></nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzRequired nzFor="om-tk-cap">{{
                    'oliveMill.field.capacityKg' | translate
                  }}</nz-form-label>
                  <nz-form-control
                    ><input
                      nz-input
                      id="om-tk-cap"
                      type="number"
                      min="0"
                      formControlName="capacity_kg"
                  /></nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzFor="om-tk-temp">{{
                    'oliveMill.field.temperature' | translate
                  }}</nz-form-label>
                  <nz-form-control
                    ><input
                      nz-input
                      id="om-tk-temp"
                      type="number"
                      step="0.1"
                      formControlName="temperature_c"
                  /></nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzFor="om-tk-row">{{
                    'oliveMill.field.gridRow' | translate
                  }}</nz-form-label>
                  <nz-form-control
                    ><input
                      nz-input
                      id="om-tk-row"
                      type="number"
                      min="1"
                      formControlName="grid_row"
                  /></nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzFor="om-tk-col">{{
                    'oliveMill.field.gridCol' | translate
                  }}</nz-form-label>
                  <nz-form-control
                    ><input
                      nz-input
                      id="om-tk-col"
                      type="number"
                      min="1"
                      formControlName="grid_col"
                  /></nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzFor="om-tk-zone">{{
                    'oliveMill.field.zoneLabel' | translate
                  }}</nz-form-label>
                  <nz-form-control
                    ><input nz-input id="om-tk-zone" formControlName="zone_label"
                  /></nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-control>
                    <label
                      for="om-tk-active"
                      nzId="om-tk-active"
                      nz-checkbox
                      formControlName="is_active"
                      >{{ 'oliveMill.field.active' | translate }}</label
                    >
                  </nz-form-control>
                </nz-form-item>
              </div>
              <div class="drawer-actions">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="save-tank"
                  [disabled]="tankForm.invalid"
                >
                  {{ 'oliveMill.action.save' | translate }}
                </button>
                <button nz-button type="button" (click)="action.set(null)">
                  {{ 'oliveMill.action.close' | translate }}
                </button>
              </div>
            </form>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class OliveMillTanksComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  protected readonly store = inject(OliveTankStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(OLIVE_MILL_MODULE);

  protected readonly formats = OM_BOTTLE_FORMATS;
  protected readonly materials = OM_TANK_MATERIALS;
  protected readonly color = categoryColor;
  protected readonly status = fillStatus;
  protected readonly fill = fillColor;
  protected readonly num = toNumber;

  protected readonly notice = signal<string | null>(null);
  protected readonly failure = signal<{ key: string; params: Record<string, string> } | null>(null);
  protected readonly action = signal<TankAction | null>(null);
  protected readonly selected = signal<OmTank | null>(null);
  protected readonly editing = signal<string | null>(null);

  protected readonly zones = computed(() => groupByZone(this.store.tanks()));
  protected readonly others = computed(() =>
    this.store.tanks().filter((t) => t.is_active && t.id !== this.selected()?.id),
  );

  protected readonly transferForm = this.fb.nonNullable.group({
    to_tank_id: ['', Validators.required],
    quantity_kg: [0, [Validators.required, Validators.min(0.001)]],
    operation_date: [''],
  });
  protected readonly packageForm = this.fb.nonNullable.group({
    bottle_format: ['0.75L' as OmBottleFormat, Validators.required],
    bottle_count: [1, [Validators.required, Validators.min(1)]],
    package_lot: [''],
    operation_date: [''],
  });
  protected readonly adjustForm = this.fb.nonNullable.group({
    quantity_kg: [0, [Validators.required, Validators.min(0.001)]],
    reason: ['', [Validators.required, Validators.maxLength(500)]],
    operation_date: [''],
  });
  protected readonly tankForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(40)]],
    description: [''],
    material: ['INOX_AISI_304' as OmTankMaterial],
    capacity_kg: [0, [Validators.required, Validators.min(1)]],
    temperature_c: [null as number | null],
    grid_row: [1],
    grid_col: [1],
    zone_label: [''],
    is_active: [true],
  });

  private readonly transferValues = toSignal(this.transferForm.valueChanges, {
    initialValue: this.transferForm.getRawValue(),
  });
  private readonly packageValues = toSignal(this.packageForm.valueChanges, {
    initialValue: this.packageForm.getRawValue(),
  });

  protected readonly blend = computed(() => {
    const target = this.store.tanks().find((t) => t.id === this.transferValues().to_tank_id);
    return blendOutcome(this.selected()?.category ?? null, target?.category ?? null);
  });
  protected readonly packageLiters = computed(() =>
    bottlingLiters(
      this.packageValues().bottle_format ?? '0',
      toNumber(this.packageValues().bottle_count),
    ),
  );

  ngOnInit(): void {
    void this.store.load();
  }

  protected lots(tank: OmTank): [string, number][] {
    return Object.entries(tank.lot_composition ?? {});
  }

  protected open(kind: Exclude<TankAction, 'tank'>, tank: OmTank): void {
    this.failure.set(null);
    this.selected.set(tank);
    if (kind === 'transfer') {
      this.transferForm.reset({
        to_tank_id: '',
        quantity_kg: toNumber(tank.stock_kg),
        operation_date: '',
      });
    } else if (kind === 'package') {
      this.packageForm.reset({
        bottle_format: '0.75L',
        bottle_count: 1,
        package_lot: '',
        operation_date: '',
      });
    } else {
      this.adjustForm.reset({ quantity_kg: 0, reason: '', operation_date: '' });
    }
    this.action.set(kind);
  }

  protected openTank(tank: OmTank | null): void {
    this.failure.set(null);
    this.editing.set(tank?.id ?? null);
    this.tankForm.reset({
      code: tank?.code ?? '',
      description: tank?.description ?? '',
      material: (tank?.material as OmTankMaterial | undefined) ?? 'INOX_AISI_304',
      capacity_kg: toNumber(tank?.capacity_kg),
      temperature_c:
        tank?.temperature_c === null || tank === null ? null : toNumber(tank?.temperature_c),
      grid_row: tank?.grid_row ?? 1,
      grid_col: tank?.grid_col ?? 1,
      zone_label: tank?.zone_label ?? '',
      is_active: tank?.is_active ?? true,
    });
    this.action.set('tank');
  }

  protected async submitTransfer(): Promise<void> {
    const from = this.selected();
    if (from === null) {
      return;
    }
    const v = this.transferForm.getRawValue();
    const outcome = await this.store.transfer({
      from_tank_id: from.id,
      to_tank_id: v.to_tank_id,
      quantity_kg: toNumber(v.quantity_kg),
      operation_date: v.operation_date === '' ? null : v.operation_date,
    });
    await this.done(
      outcome,
      this.store.lastTransfer()?.downgraded
        ? 'oliveMill.message.transferDowngraded'
        : 'oliveMill.message.transferDone',
    );
  }

  protected async submitPackage(): Promise<void> {
    const tank = this.selected();
    if (tank === null) {
      return;
    }
    const v = this.packageForm.getRawValue();
    const outcome = await this.store.packageOil({
      tank_id: tank.id,
      bottle_format: v.bottle_format,
      bottle_count: toNumber(v.bottle_count),
      package_lot: v.package_lot === '' ? null : v.package_lot,
      operation_date: v.operation_date === '' ? null : v.operation_date,
    });
    await this.done(outcome, 'oliveMill.message.packaged');
  }

  protected async submitAdjust(): Promise<void> {
    const tank = this.selected();
    if (tank === null) {
      return;
    }
    const v = this.adjustForm.getRawValue();
    const outcome = await this.store.adjust({
      tank_id: tank.id,
      quantity_kg: toNumber(v.quantity_kg),
      reason: v.reason,
      operation_date: v.operation_date === '' ? null : v.operation_date,
    });
    await this.done(outcome, 'oliveMill.message.adjusted');
  }

  protected async submitTank(): Promise<void> {
    const v = this.tankForm.getRawValue();
    const outcome = await this.store.save(
      {
        code: v.code,
        description: v.description === '' ? null : v.description,
        material: v.material,
        capacity_kg: toNumber(v.capacity_kg),
        temperature_c: v.temperature_c,
        grid_row: toNumber(v.grid_row),
        grid_col: toNumber(v.grid_col),
        zone_label: v.zone_label === '' ? null : v.zone_label,
        is_active: v.is_active,
      },
      this.editing(),
    );
    await this.done(outcome, 'oliveMill.message.tankSaved');
  }

  protected async remove(tank: OmTank): Promise<void> {
    await this.done(await this.store.remove(tank.id), 'oliveMill.message.tankDeleted', false);
  }

  private async done(outcome: OmOutcome, success: string, closeDrawer = true): Promise<void> {
    this.failure.set(
      outcome.ok
        ? null
        : { key: outcome.errorKey ?? 'oliveMill.error.unknown', params: outcome.params },
    );
    this.notice.set(outcome.ok ? success : null);
    if (outcome.ok) {
      if (closeDrawer) {
        this.action.set(null);
      }
      await this.store.load();
    }
  }
}
