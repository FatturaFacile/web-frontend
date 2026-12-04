import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { firstValueFrom } from 'rxjs';
import { WlCartonType, WlItemProfile, WmsLogisticsApiService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { failure, WpFeedback } from '../wms-picking/wms-picking.util';
import { WlTagComponent } from './wl-tag.component';
import { dimensions, num, volumeLitres } from './wms-logistics.util';

/** A carton type being created or changed. */
interface CartonDraft {
  code: string;
  name: string;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  tare_weight_kg: number | null;
  max_weight_kg: number | null;
  unit_cost: number | null;
  is_active: boolean;
}

/** The logistic profile of an item being changed. */
interface ProfileDraft {
  stock_item_id: string;
  sku: string;
  name: string;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  is_stackable: boolean;
}

const emptyCarton = (): CartonDraft => ({
  code: '',
  name: '',
  length_cm: null,
  width_cm: null,
  height_cm: null,
  tare_weight_kg: 0,
  max_weight_kg: null,
  unit_cost: null,
  is_active: true,
});

/**
 * The carton-type master the automatic cartonization proposes parcels from, and the dimensions and stackability of the items
 * (the catalogue knows only weight and volume), which the cartonization and the pallet building work from.
 */
@Component({
  selector: 'app-carton-types',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    WlTagComponent,
  ],
  styleUrl: '../wms-picking/wms-picking.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.WMS_CARTON_TYPES' | translate"
      [subtitle]="'WMSLOG.UI.cartons.subtitle' | translate"
    ></app-page-header>

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="carton-feedback"
        role="alert"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'WMSLOG.UI.cartons.tabTypes' | translate">
        <div class="toolbar">
          <button nz-button nzType="primary" data-test="carton-new" (click)="editCarton(null)">
            {{ 'WMSLOG.UI.cartons.add' | translate }}
          </button>
        </div>
        <nz-table
          nzSize="small"
          data-test="carton-table"
          [nzData]="types()"
          [nzLoading]="loading()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'WMSLOG.UI.field.code' | translate }}</th>
              <th>{{ 'WMSLOG.UI.field.name' | translate }}</th>
              <th>{{ 'WMSLOG.UI.column.dimensions' | translate }}</th>
              <th>{{ 'WMSLOG.UI.column.volume' | translate }}</th>
              <th>{{ 'WMSLOG.UI.field.tare' | translate }}</th>
              <th>{{ 'WMSLOG.UI.field.maxWeight' | translate }}</th>
              <th>{{ 'WMSLOG.UI.field.unitCost' | translate }}</th>
              <th>{{ 'WMSLOG.UI.column.status' | translate }}</th>
              <th>{{ 'WMSLOG.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (type of types(); track type.id) {
              <tr>
                <td class="mono">{{ type.code }}</td>
                <td>{{ type.name }}</td>
                <td>{{ dims(type) }}</td>
                <td>{{ litres(type) }} l</td>
                <td>{{ type.tare_weight_kg }} kg</td>
                <td>{{ type.max_weight_kg ? type.max_weight_kg + ' kg' : '-' }}</td>
                <td>{{ type.unit_cost ?? '-' }}</td>
                <td>
                  <app-wl-tag
                    [value]="type.is_active ? 'active' : 'inactive'"
                    [color]="type.is_active ? 'success' : 'default'"
                    [icon]="type.is_active ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-pause'"
                  />
                </td>
                <td class="actions">
                  <button nz-button nzSize="small" (click)="editCarton(type)">
                    {{ 'WMSLOG.UI.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSLOG.UI.confirm.delete' | translate"
                    (nzOnConfirm)="deleteCarton(type)"
                  >
                    {{ 'WMSLOG.UI.action.delete' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'WMSLOG.UI.cartons.tabProfiles' | translate">
        <div class="toolbar">
          <label class="field wide" for="profile-search">
            <span>{{ 'WMSLOG.UI.profile.search' | translate }}</span>
            <input
              nz-input
              id="profile-search"
              data-test="profile-search"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              (keydown.enter)="loadProfiles(1)"
            />
          </label>
          <label class="field" for="profile-missing">
            <span>{{ 'WMSLOG.UI.profile.missingOnly' | translate }}</span>
            <nz-switch
              nzId="profile-missing"
              data-test="profile-missing"
              [ngModel]="missingOnly()"
              (ngModelChange)="missingOnly.set($event); loadProfiles(1)"
            ></nz-switch>
          </label>
          <button nz-button data-test="profile-load" (click)="loadProfiles(1)">
            {{ 'WMSLOG.UI.action.search' | translate }}
          </button>
        </div>
        <nz-table
          nzSize="small"
          data-test="profile-table"
          [nzData]="profiles()"
          [nzLoading]="loadingProfiles()"
          [nzFrontPagination]="false"
          [nzTotal]="profileTotal()"
          [nzPageIndex]="profilePage()"
          [nzPageSize]="25"
          (nzPageIndexChange)="loadProfiles($event)"
        >
          <thead>
            <tr>
              <th>{{ 'WMSLOG.UI.profile.sku' | translate }}</th>
              <th>{{ 'WMSLOG.UI.field.name' | translate }}</th>
              <th>{{ 'WMSLOG.UI.profile.weight' | translate }}</th>
              <th>{{ 'WMSLOG.UI.column.dimensions' | translate }}</th>
              <th>{{ 'WMSLOG.UI.profile.stackable' | translate }}</th>
              <th>{{ 'WMSLOG.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (item of profiles(); track item.stock_item_id) {
              <tr>
                <td class="mono">{{ item.sku }}</td>
                <td>{{ item.name }}</td>
                <td>{{ item.weight_kg ?? '-' }}</td>
                <td>
                  @if (item.has_dimensions) {
                    {{ dims(item) }}
                  } @else {
                    <app-wl-tag value="noDimensions" color="warning" icon="fa-solid fa-ruler-combined" />
                  }
                </td>
                <td>{{ (item.is_stackable ? 'WMSLOG.UI.yes' : 'WMSLOG.UI.no') | translate }}</td>
                <td class="actions">
                  <button nz-button nzSize="small" (click)="editProfile(item)">
                    {{ 'WMSLOG.UI.action.edit' | translate }}
                  </button>
                  @if (item.has_profile) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'WMSLOG.UI.confirm.reset' | translate"
                      (nzOnConfirm)="resetProfile(item)"
                    >
                      {{ 'WMSLOG.UI.action.reset' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="carton() !== null"
      [nzTitle]="'WMSLOG.UI.cartons.type' | translate"
      [nzOkLoading]="saving()"
      (nzOnCancel)="carton.set(null)"
      (nzOnOk)="saveCarton()"
    >
      <ng-container *nzModalContent>
        @if (carton(); as draft) {
          <div class="form-grid">
            <label class="field" for="carton-code"
              ><span>{{ 'WMSLOG.UI.field.code' | translate }}</span
              ><input
                nz-input
                id="carton-code"
                [ngModel]="draft.code"
                (ngModelChange)="patchCarton({ code: $event })"
            /></label>
            <label class="field" for="carton-name"
              ><span>{{ 'WMSLOG.UI.field.name' | translate }}</span
              ><input
                nz-input
                id="carton-name"
                [ngModel]="draft.name"
                (ngModelChange)="patchCarton({ name: $event })"
            /></label>
            <label class="field" for="carton-length"
              ><span>{{ 'WMSLOG.UI.field.length' | translate }}</span
              ><nz-input-number
                nzId="carton-length"
                [nzMin]="0.1"
                [nzStep]="1"
                [ngModel]="draft.length_cm"
                (ngModelChange)="patchCarton({ length_cm: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="carton-width"
              ><span>{{ 'WMSLOG.UI.field.width' | translate }}</span
              ><nz-input-number
                nzId="carton-width"
                [nzMin]="0.1"
                [nzStep]="1"
                [ngModel]="draft.width_cm"
                (ngModelChange)="patchCarton({ width_cm: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="carton-height"
              ><span>{{ 'WMSLOG.UI.field.height' | translate }}</span
              ><nz-input-number
                nzId="carton-height"
                [nzMin]="0.1"
                [nzStep]="1"
                [ngModel]="draft.height_cm"
                (ngModelChange)="patchCarton({ height_cm: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="carton-tare"
              ><span>{{ 'WMSLOG.UI.field.tare' | translate }}</span
              ><nz-input-number
                nzId="carton-tare"
                [nzMin]="0"
                [nzStep]="0.05"
                [nzPrecision]="3"
                [ngModel]="draft.tare_weight_kg"
                (ngModelChange)="patchCarton({ tare_weight_kg: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="carton-max"
              ><span>{{ 'WMSLOG.UI.field.maxWeight' | translate }}</span
              ><nz-input-number
                nzId="carton-max"
                [nzMin]="0"
                [nzStep]="1"
                [nzPrecision]="3"
                [ngModel]="draft.max_weight_kg"
                (ngModelChange)="patchCarton({ max_weight_kg: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="carton-cost"
              ><span>{{ 'WMSLOG.UI.field.unitCost' | translate }}</span
              ><nz-input-number
                nzId="carton-cost"
                [nzMin]="0"
                [nzStep]="0.01"
                [ngModel]="draft.unit_cost"
                (ngModelChange)="patchCarton({ unit_cost: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="carton-active"
              ><span>{{ 'WMSLOG.UI.field.active' | translate }}</span
              ><nz-switch
                nzId="carton-active"
                [ngModel]="draft.is_active"
                (ngModelChange)="patchCarton({ is_active: $event })"
              ></nz-switch
            ></label>
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="profile() !== null"
      [nzTitle]="'WMSLOG.UI.profile.edit' | translate"
      [nzOkLoading]="saving()"
      (nzOnCancel)="profile.set(null)"
      (nzOnOk)="saveProfile()"
    >
      <ng-container *nzModalContent>
        @if (profile(); as draft) {
          <p>
            <strong class="mono">{{ draft.sku }}</strong> · {{ draft.name }}
          </p>
          <p class="hint">{{ 'WMSLOG.UI.profile.dimensionsHint' | translate }}</p>
          <div class="form-grid">
            <label class="field" for="profile-length"
              ><span>{{ 'WMSLOG.UI.field.length' | translate }}</span
              ><nz-input-number
                nzId="profile-length"
                [nzMin]="0.1"
                [nzStep]="1"
                [ngModel]="draft.length_cm"
                (ngModelChange)="patchProfile({ length_cm: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="profile-width"
              ><span>{{ 'WMSLOG.UI.field.width' | translate }}</span
              ><nz-input-number
                nzId="profile-width"
                [nzMin]="0.1"
                [nzStep]="1"
                [ngModel]="draft.width_cm"
                (ngModelChange)="patchProfile({ width_cm: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="profile-height"
              ><span>{{ 'WMSLOG.UI.field.height' | translate }}</span
              ><nz-input-number
                nzId="profile-height"
                [nzMin]="0.1"
                [nzStep]="1"
                [ngModel]="draft.height_cm"
                (ngModelChange)="patchProfile({ height_cm: $event })"
              ></nz-input-number
            ></label>
            <label class="field" for="profile-stackable"
              ><span>{{ 'WMSLOG.UI.profile.stackable' | translate }}</span
              ><nz-switch
                nzId="profile-stackable"
                [ngModel]="draft.is_stackable"
                (ngModelChange)="patchProfile({ is_stackable: $event })"
              ></nz-switch
            ></label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class CartonTypesComponent implements OnInit {
  private readonly api = inject(WmsLogisticsApiService);

  protected readonly types = signal<WlCartonType[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly feedback = signal<WpFeedback | null>(null);
  protected readonly carton = signal<CartonDraft | null>(null);
  private readonly cartonId = signal<string | null>(null);

  protected readonly profiles = signal<WlItemProfile[]>([]);
  protected readonly loadingProfiles = signal(false);
  protected readonly profileTotal = signal(0);
  protected readonly profilePage = signal(1);
  protected readonly search = signal('');
  protected readonly missingOnly = signal(false);
  protected readonly profile = signal<ProfileDraft | null>(null);

  ngOnInit(): void {
    void this.loadTypes();
    void this.loadProfiles(1);
  }

  protected dims = dimensions;
  protected litres = volumeLitres;

  protected editCarton(type: WlCartonType | null): void {
    this.cartonId.set(type?.id ?? null);
    this.carton.set(
      type === null
        ? emptyCarton()
        : {
            code: type.code,
            name: type.name,
            length_cm: num(type.length_cm),
            width_cm: num(type.width_cm),
            height_cm: num(type.height_cm),
            tare_weight_kg: num(type.tare_weight_kg),
            max_weight_kg: type.max_weight_kg === null ? null : num(type.max_weight_kg),
            unit_cost: type.unit_cost === null ? null : num(type.unit_cost),
            is_active: type.is_active,
          },
    );
  }

  protected patchCarton(change: Partial<CartonDraft>): void {
    this.carton.update((draft) => (draft === null ? draft : { ...draft, ...change }));
  }

  protected async saveCarton(): Promise<void> {
    const draft = this.carton();
    if (draft === null) {
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.saveCartonType(
          {
            code: draft.code,
            name: draft.name,
            length_cm: draft.length_cm ?? 0,
            width_cm: draft.width_cm ?? 0,
            height_cm: draft.height_cm ?? 0,
            tare_weight_kg: draft.tare_weight_kg ?? 0,
            max_weight_kg: draft.max_weight_kg,
            unit_cost: draft.unit_cost,
            is_active: draft.is_active,
          },
          this.cartonId() ?? undefined,
        ),
      );
      this.carton.set(null);
      this.feedback.set({ type: 'success', key: 'WMSLOG.UI.cartons.saved' });
      await this.loadTypes();
    } catch (error) {
      this.feedback.set(failure(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async deleteCarton(type: WlCartonType): Promise<void> {
    try {
      await firstValueFrom(this.api.deleteCartonType(type.id));
      this.feedback.set({ type: 'success', key: 'WMSLOG.UI.cartons.deleted' });
      await this.loadTypes();
    } catch (error) {
      this.feedback.set(failure(error));
    }
  }

  protected editProfile(item: WlItemProfile): void {
    this.profile.set({
      stock_item_id: item.stock_item_id,
      sku: item.sku,
      name: item.name,
      length_cm: item.has_dimensions ? num(item.length_cm) : null,
      width_cm: item.has_dimensions ? num(item.width_cm) : null,
      height_cm: item.has_dimensions ? num(item.height_cm) : null,
      is_stackable: item.is_stackable,
    });
  }

  protected patchProfile(change: Partial<ProfileDraft>): void {
    this.profile.update((draft) => (draft === null ? draft : { ...draft, ...change }));
  }

  protected async saveProfile(): Promise<void> {
    const draft = this.profile();
    if (draft === null) {
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.saveItemProfile(draft.stock_item_id, {
          length_cm: draft.length_cm,
          width_cm: draft.width_cm,
          height_cm: draft.height_cm,
          is_stackable: draft.is_stackable,
        }),
      );
      this.profile.set(null);
      this.feedback.set({ type: 'success', key: 'WMSLOG.UI.profile.saved' });
      await this.loadProfiles(this.profilePage());
    } catch (error) {
      this.feedback.set(failure(error));
    } finally {
      this.saving.set(false);
    }
  }

  protected async resetProfile(item: WlItemProfile): Promise<void> {
    try {
      await firstValueFrom(this.api.resetItemProfile(item.stock_item_id));
      this.feedback.set({ type: 'success', key: 'WMSLOG.UI.profile.resetDone' });
      await this.loadProfiles(this.profilePage());
    } catch (error) {
      this.feedback.set(failure(error));
    }
  }

  protected async loadProfiles(page: number): Promise<void> {
    this.loadingProfiles.set(true);
    try {
      const response = await firstValueFrom(
        this.api.listItemProfiles({
          search: this.search(),
          missing: this.missingOnly(),
          page,
        }),
      );
      this.profiles.set(response.data);
      this.profileTotal.set(response.meta?.total ?? response.data.length);
      this.profilePage.set(page);
    } catch (error) {
      this.feedback.set(failure(error));
    } finally {
      this.loadingProfiles.set(false);
    }
  }

  private async loadTypes(): Promise<void> {
    this.loading.set(true);
    try {
      this.types.set((await firstValueFrom(this.api.listCartonTypes())).data);
    } catch (error) {
      this.feedback.set(failure(error));
    } finally {
      this.loading.set(false);
    }
  }
}
