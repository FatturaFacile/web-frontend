import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DAIRY_JURISDICTIONS,
  DAIRY_TANK_STATUSES,
  DairyBreeder,
  DairyJurisdiction,
  DairyTank,
  DairyTankStatus,
} from '@core';
import { TranslatePipe } from '@shared';
import { CollectionStore } from './collection.store';
import { blankToNull, enumKey, sharePct, statusColor, toNumber } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';

interface BreederForm {
  id: string | null;
  code: string;
  name: string;
  jurisdiction: DairyJurisdiction;
  farmCode: string;
  tvd: string;
  bdm: string;
  asl: string;
  cuaa: string;
  municipality: string;
  region: string;
  active: boolean;
  notes: string;
}

interface TankForm {
  id: string | null;
  code: string;
  name: string;
  capacity: number | null;
  status: DairyTankStatus;
}

function emptyBreeder(): BreederForm {
  return {
    id: null,
    code: '',
    name: '',
    jurisdiction: 'CH',
    farmCode: '',
    tvd: '',
    bdm: '',
    asl: '',
    cuaa: '',
    municipality: '',
    region: '',
    active: true,
    notes: '',
  };
}

function emptyTank(): TankForm {
  return { id: null, code: '', name: '', capacity: null, status: 'active' };
}

/**
 * Breeder and tank registry (Mod 298): the farms with their Swiss (TVD / BDM) and Italian (ASL / CUAA) identifiers and the milk
 * tanks with their live volume and mass.
 */
@Component({
  selector: 'app-dairy-registry-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-card
      [nzTitle]="'DAIRY.REGISTRY.BREEDERS' | translate"
      nzSize="small"
      [nzExtra]="breederExtra"
    >
      <nz-table #breederTable nzSize="small" [nzData]="store.breeders()" [nzPageSize]="10">
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.CODE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.NAME' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.JURISDICTION' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.FARM_CODE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.IDENTIFIERS' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.MUNICIPALITY' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (breeder of breederTable.data; track breeder.id) {
            <tr>
              <td>{{ breeder.code }}</td>
              <td>{{ breeder.name }}</td>
              <td>{{ jurisdictionKey(breeder.jurisdiction) | translate }}</td>
              <td>{{ breeder.farm_code ?? '' }}</td>
              <td>{{ identifiers(breeder) }}</td>
              <td>{{ breeder.municipality ?? '' }}</td>
              <td>
                <nz-tag [nzColor]="breeder.is_active ? 'green' : 'default'">{{
                  (breeder.is_active ? 'DAIRY.ACTION.ACTIVE' : 'DAIRY.ACTION.INACTIVE') | translate
                }}</nz-tag>
              </td>
              <td>
                @if (canWrite()) {
                  <button nz-button nzType="link" (click)="editBreeder(breeder)">
                    {{ 'DAIRY.ACTION.EDIT' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="link"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'DAIRY.REGISTRY.CONFIRM_DELETE' | translate"
                    (nzOnConfirm)="removeBreeder(breeder.id)"
                  >
                    {{ 'DAIRY.ACTION.DELETE' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
    <ng-template #breederExtra>
      @if (canWrite()) {
        <button nz-button nzType="primary" nzSize="small" (click)="newBreeder()">
          {{ 'DAIRY.REGISTRY.NEW_BREEDER' | translate }}
        </button>
      }
    </ng-template>

    <nz-card
      class="tanks"
      [nzTitle]="'DAIRY.REGISTRY.TANKS' | translate"
      nzSize="small"
      [nzExtra]="tankExtra"
    >
      <nz-table #tankTable nzSize="small" [nzData]="store.tanks()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.CODE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.NAME' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.CAPACITY' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.FILL' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.LAST_CLEANED' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (tank of tankTable.data; track tank.id) {
            <tr>
              <td>{{ tank.code }}</td>
              <td>{{ tank.name }}</td>
              <td>{{ tank.capacity_liters | number: '1.0-0' }}</td>
              <td>
                <nz-progress [nzPercent]="fill(tank)" nzSize="small"></nz-progress>
                <span class="sub">{{ tank.current_volume_liters | number: '1.0-0' }} L</span>
              </td>
              <td>{{ tank.current_weight_kg | number: '1.0-0' }}</td>
              <td>
                <nz-tag [nzColor]="color(tank.status)">{{
                  tankStatusKey(tank.status) | translate
                }}</nz-tag>
              </td>
              <td>{{ tank.last_cleaned_at ?? '' }}</td>
              <td>
                @if (canWrite()) {
                  <button nz-button nzType="link" (click)="editTank(tank)">
                    {{ 'DAIRY.ACTION.EDIT' | translate }}
                  </button>
                  <button nz-button nzType="link" (click)="cleanTank(tank)">
                    {{ 'DAIRY.REGISTRY.CLEAN' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
    <ng-template #tankExtra>
      @if (canWrite()) {
        <button nz-button nzType="primary" nzSize="small" (click)="newTank()">
          {{ 'DAIRY.REGISTRY.NEW_TANK' | translate }}
        </button>
      }
    </ng-template>

    <nz-modal
      [nzVisible]="breederOpen()"
      [nzTitle]="'DAIRY.REGISTRY.BREEDER_EDITOR' | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!breederValid()"
      [nzOkLoading]="store.saving()"
      nzWidth="720px"
      (nzOnCancel)="breederOpen.set(false)"
      (nzOnOk)="saveBreeder()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-br-code"
            ><span>{{ 'DAIRY.FIELD.CODE' | translate }}</span
            ><input
              nz-input
              id="dairy-br-code"
              [ngModel]="breeder().code"
              (ngModelChange)="patchBreeder({ code: $event })"
          /></label>
          <label class="field" for="dairy-br-name"
            ><span>{{ 'DAIRY.FIELD.NAME' | translate }}</span
            ><input
              nz-input
              id="dairy-br-name"
              [ngModel]="breeder().name"
              (ngModelChange)="patchBreeder({ name: $event })"
          /></label>
          <label class="field" for="dairy-br-jur">
            <span>{{ 'DAIRY.FIELD.JURISDICTION' | translate }}</span>
            <nz-select
              nzId="dairy-br-jur"
              [ngModel]="breeder().jurisdiction"
              (ngModelChange)="patchBreeder({ jurisdiction: $event })"
            >
              @for (jurisdiction of jurisdictions; track jurisdiction) {
                <nz-option
                  [nzValue]="jurisdiction"
                  [nzLabel]="jurisdictionKey(jurisdiction) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-br-farm"
            ><span>{{ 'DAIRY.FIELD.FARM_CODE' | translate }}</span
            ><input
              nz-input
              id="dairy-br-farm"
              [ngModel]="breeder().farmCode"
              (ngModelChange)="patchBreeder({ farmCode: $event })"
          /></label>
          @if (breeder().jurisdiction === 'CH') {
            <label class="field" for="dairy-br-tvd"
              ><span>{{ 'DAIRY.FIELD.TVD' | translate }}</span
              ><input
                nz-input
                id="dairy-br-tvd"
                [ngModel]="breeder().tvd"
                (ngModelChange)="patchBreeder({ tvd: $event })"
            /></label>
            <label class="field" for="dairy-br-bdm"
              ><span>{{ 'DAIRY.FIELD.BDM' | translate }}</span
              ><input
                nz-input
                id="dairy-br-bdm"
                [ngModel]="breeder().bdm"
                (ngModelChange)="patchBreeder({ bdm: $event })"
            /></label>
          } @else {
            <label class="field" for="dairy-br-asl"
              ><span>{{ 'DAIRY.FIELD.ASL' | translate }}</span
              ><input
                nz-input
                id="dairy-br-asl"
                [ngModel]="breeder().asl"
                (ngModelChange)="patchBreeder({ asl: $event })"
            /></label>
            <label class="field" for="dairy-br-cuaa"
              ><span>{{ 'DAIRY.FIELD.CUAA' | translate }}</span
              ><input
                nz-input
                id="dairy-br-cuaa"
                [ngModel]="breeder().cuaa"
                (ngModelChange)="patchBreeder({ cuaa: $event })"
            /></label>
          }
          <label class="field" for="dairy-br-mun"
            ><span>{{ 'DAIRY.FIELD.MUNICIPALITY' | translate }}</span
            ><input
              nz-input
              id="dairy-br-mun"
              [ngModel]="breeder().municipality"
              (ngModelChange)="patchBreeder({ municipality: $event })"
          /></label>
          <label class="field" for="dairy-br-reg"
            ><span>{{ 'DAIRY.FIELD.REGION' | translate }}</span
            ><input
              nz-input
              id="dairy-br-reg"
              [ngModel]="breeder().region"
              (ngModelChange)="patchBreeder({ region: $event })"
          /></label>
          <label class="field" for="dairy-br-notes"
            ><span>{{ 'DAIRY.FIELD.NOTES' | translate }}</span
            ><input
              nz-input
              id="dairy-br-notes"
              [ngModel]="breeder().notes"
              (ngModelChange)="patchBreeder({ notes: $event })"
          /></label>
          <label
            for="dairy-cb-3"
            nzId="dairy-cb-3"
            nz-checkbox
            [ngModel]="breeder().active"
            (ngModelChange)="patchBreeder({ active: $event })"
            >{{ 'DAIRY.ACTION.ACTIVE' | translate }}</label
          >
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="tankOpen()"
      [nzTitle]="'DAIRY.REGISTRY.TANK_EDITOR' | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!tankValid()"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="tankOpen.set(false)"
      (nzOnOk)="saveTank()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-tk-code"
            ><span>{{ 'DAIRY.FIELD.CODE' | translate }}</span
            ><input
              nz-input
              id="dairy-tk-code"
              [ngModel]="tank().code"
              (ngModelChange)="patchTank({ code: $event })"
          /></label>
          <label class="field" for="dairy-tk-name"
            ><span>{{ 'DAIRY.FIELD.NAME' | translate }}</span
            ><input
              nz-input
              id="dairy-tk-name"
              [ngModel]="tank().name"
              (ngModelChange)="patchTank({ name: $event })"
          /></label>
          <label class="field" for="dairy-tk-cap"
            ><span>{{ 'DAIRY.FIELD.CAPACITY' | translate }}</span
            ><nz-input-number
              nzId="dairy-tk-cap"
              [nzMin]="1"
              [nzStep]="100"
              [ngModel]="tank().capacity"
              (ngModelChange)="patchTank({ capacity: $event })"
            ></nz-input-number
          ></label>
          <label class="field" for="dairy-tk-status">
            <span>{{ 'DAIRY.FIELD.STATUS' | translate }}</span>
            <nz-select
              nzId="dairy-tk-status"
              [ngModel]="tank().status"
              (ngModelChange)="patchTank({ status: $event })"
            >
              @for (status of tankStatuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="tankStatusKey(status) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .tanks {
      margin-top: 16px;
    }

    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .sub {
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class RegistryPanelComponent {
  readonly canWrite = input.required<boolean>();

  readonly store = inject(CollectionStore);
  readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly jurisdictions = DAIRY_JURISDICTIONS;
  protected readonly tankStatuses = DAIRY_TANK_STATUSES;
  protected readonly breederOpen = signal(false);
  protected readonly tankOpen = signal(false);
  protected readonly breeder = signal<BreederForm>(emptyBreeder());
  protected readonly tank = signal<TankForm>(emptyTank());

  protected readonly breederValid = computed(
    () => this.breeder().code.trim() !== '' && this.breeder().name.trim() !== '',
  );
  protected readonly tankValid = computed(
    () =>
      this.tank().code.trim() !== '' &&
      this.tank().name.trim() !== '' &&
      (this.tank().capacity ?? 0) > 0,
  );

  protected jurisdictionKey(value: string): string {
    return enumKey('jurisdiction', value);
  }

  protected tankStatusKey(value: string): string {
    return enumKey('tank_status', value);
  }

  protected color(status: string): string {
    return statusColor(status);
  }

  protected fill(tank: DairyTank): number {
    return Math.min(
      100,
      sharePct(toNumber(tank.current_volume_liters), toNumber(tank.capacity_liters)),
    );
  }

  protected identifiers(breeder: DairyBreeder): string {
    return [breeder.tvd_number, breeder.bdm_number, breeder.asl_code, breeder.cuaa]
      .filter((value): value is string => !!value)
      .join(' · ');
  }

  protected newBreeder(): void {
    this.breeder.set(emptyBreeder());
    this.breederOpen.set(true);
  }

  protected editBreeder(breeder: DairyBreeder): void {
    this.breeder.set({
      id: breeder.id,
      code: breeder.code,
      name: breeder.name,
      jurisdiction: breeder.jurisdiction,
      farmCode: breeder.farm_code ?? '',
      tvd: breeder.tvd_number ?? '',
      bdm: breeder.bdm_number ?? '',
      asl: breeder.asl_code ?? '',
      cuaa: breeder.cuaa ?? '',
      municipality: breeder.municipality ?? '',
      region: breeder.canton_or_province ?? '',
      active: breeder.is_active,
      notes: breeder.notes ?? '',
    });
    this.breederOpen.set(true);
  }

  protected patchBreeder(change: Partial<BreederForm>): void {
    this.breeder.update((form) => ({ ...form, ...change }));
  }

  protected async saveBreeder(): Promise<void> {
    const form = this.breeder();
    const swiss = form.jurisdiction === 'CH';
    const outcome = await this.store.saveBreeder(form.id, {
      code: form.code.trim(),
      name: form.name.trim(),
      jurisdiction: form.jurisdiction,
      contact_id: null,
      farm_code: blankToNull(form.farmCode),
      tvd_number: swiss ? blankToNull(form.tvd) : null,
      bdm_number: swiss ? blankToNull(form.bdm) : null,
      asl_code: swiss ? null : blankToNull(form.asl),
      cuaa: swiss ? null : blankToNull(form.cuaa),
      municipality: blankToNull(form.municipality),
      canton_or_province: blankToNull(form.region),
      is_active: form.active,
      notes: blankToNull(form.notes),
    });
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.breederOpen.set(false);
      await this.lookups.load(true);
    }
  }

  protected async removeBreeder(id: string): Promise<void> {
    this.feedback.report(await this.store.removeBreeder(id), 'DAIRY.MSG.DELETED');
    await this.lookups.load(true);
  }

  protected newTank(): void {
    this.tank.set(emptyTank());
    this.tankOpen.set(true);
  }

  protected editTank(tank: DairyTank): void {
    this.tank.set({
      id: tank.id,
      code: tank.code,
      name: tank.name,
      capacity: toNumber(tank.capacity_liters),
      status: tank.status,
    });
    this.tankOpen.set(true);
  }

  protected patchTank(change: Partial<TankForm>): void {
    this.tank.update((form) => ({ ...form, ...change }));
  }

  protected async saveTank(): Promise<void> {
    const form = this.tank();
    const outcome = await this.store.saveTank(form.id, {
      code: form.code.trim(),
      name: form.name.trim(),
      capacity_liters: form.capacity ?? 0,
      status: form.status,
    });
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.tankOpen.set(false);
      await this.lookups.load(true);
    }
  }

  protected async cleanTank(tank: DairyTank): Promise<void> {
    this.feedback.report(await this.store.cleanTank(tank.id), 'DAIRY.REGISTRY.CLEANED');
    await this.lookups.load(true);
  }
}
