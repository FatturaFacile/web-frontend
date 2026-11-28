import { DecimalPipe } from '@angular/common';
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
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EW_MATERIALS,
  EW_ORIGINS,
  EW_REGULATORY_CLASSES,
  EwColorway,
  EwLensType,
  EwMaterial,
  EwModel,
  EwModelPayload,
  EwOrigin,
  EwRegulatoryClass,
  EwVariant,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EwCollectionStore, EwLookupStore } from './eyewear.stores';
import { availabilityColor, EwFeedback, feedbackOf, parseCaliber, toNumber } from './eyewear.util';

interface ModelForm {
  code: string;
  name: string;
  brand: string;
  collection: string;
  regulatory_class: EwRegulatoryClass;
  material: EwMaterial;
  basic_udi_di: string;
  eudamed_reference: string;
  iso_standard: string;
  country_of_origin: EwOrigin;
  laser_template_left: string;
  laser_template_right: string;
  is_active: boolean;
  notes: string;
}

interface ColorwayForm {
  code: string;
  name: string;
  front_color: string;
  temple_color: string;
  front_image_url: string;
  three_quarter_image_url: string;
  is_active: boolean;
}

function emptyModel(): ModelForm {
  return {
    code: '',
    name: '',
    brand: '',
    collection: '',
    regulatory_class: 'MEDICAL_DEVICE_CLASS_I_MDR',
    material: 'CELLULOSE_ACETATE',
    basic_udi_di: '',
    eudamed_reference: '',
    iso_standard: '',
    country_of_origin: 'MADE_IN_ITALY',
    laser_template_left: '',
    laser_template_right: '',
    is_active: true,
    notes: '',
  };
}

function emptyColorway(): ColorwayForm {
  return {
    code: '',
    name: '',
    front_color: '',
    temple_color: '',
    front_image_url: '',
    three_quarter_image_url: '',
    is_active: true,
  };
}

const blank = (value: string): string | null => (value.trim() === '' ? null : value.trim());

/**
 * Collection and 4D matrix configurator: the models with their regulatory data, the caliber grid (52□18-145), the colorways, the
 * generation of the Model x Colorway x Caliber x Lens variant matrix with UDI / EAN / hang tag codes and the exact laser marking strings.
 */
@Component({
  selector: 'app-eyewear-collection',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EwCollectionStore],
  styleUrl: './eyewear.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EYEWEAR_COLLECTION' | translate"
      [subtitle]="'eyewear.section.collectionSubtitle' | translate"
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
      <label class="field" for="ew-search">
        <span>{{ 'eyewear.filter.search' | translate }}</span>
        <input nz-input id="ew-search" [(ngModel)]="search" (ngModelChange)="reload()" />
      </label>
      <label class="field" for="ew-class">
        <span>{{ 'eyewear.filter.regulatoryClass' | translate }}</span>
        <nz-select
          nzId="ew-class"
          nzAllowClear
          [(ngModel)]="classFilter"
          (ngModelChange)="reload()"
        >
          @for (value of classes; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'eyewear.regulatoryClass.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-model" (click)="openModelForm(null)">
        {{ 'eyewear.action.newModel' | translate }}
      </button>
    </div>

    <div class="layout-two">
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table #table [nzData]="store.items()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'eyewear.column.code' | translate }}</th>
              <th>{{ 'eyewear.column.model' | translate }}</th>
              <th>{{ 'eyewear.column.regulatoryClass' | translate }}</th>
              <th>{{ 'eyewear.column.material' | translate }}</th>
              <th>{{ 'eyewear.column.variants' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (model of table.data; track model.id) {
              <tr data-test="model-row">
                <td>{{ model.code }}</td>
                <td>{{ model.brand }} {{ model.name }}</td>
                <td>
                  <nz-tag
                    [nzColor]="
                      model.regulatory_class === 'PPE_SUNGLASSES_ISO12312' ? 'gold' : 'blue'
                    "
                  >
                    {{ 'eyewear.regulatoryClass.' + model.regulatory_class | translate }}
                  </nz-tag>
                </td>
                <td>{{ 'eyewear.material.' + model.material | translate }}</td>
                <td>{{ model.variants_count ?? 0 }}</td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    data-test="open-model"
                    (click)="store.open(model.id)"
                  >
                    {{ 'eyewear.action.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>

      @if (store.detail(); as model) {
        <section data-test="model-detail">
          <h3>{{ model.brand }} {{ model.name }} ({{ model.code }})</h3>
          <p class="hint">
            {{ 'eyewear.regulatoryClass.' + model.regulatory_class | translate }} ·
            {{ model.iso_standard }} ·
            {{ 'eyewear.origin.' + model.country_of_origin | translate }}
          </p>
          <p class="mono">
            {{ 'eyewear.field.basicUdiDi' | translate }}: {{ model.basic_udi_di ?? '—' }} ·
            {{ 'eyewear.field.eudamedReference' | translate }}: {{ model.eudamed_reference ?? '—' }}
          </p>
          <div class="toolbar">
            <button nz-button nzSize="small" (click)="openModelForm(model)">
              {{ 'eyewear.action.edit' | translate }}
            </button>
            <button nz-button nzSize="small" nzDanger (click)="removeModel(model)">
              {{ 'eyewear.action.delete' | translate }}
            </button>
            <button nz-button nzSize="small" (click)="store.close()">
              {{ 'eyewear.action.close' | translate }}
            </button>
          </div>

          <h4 class="section-title">{{ 'eyewear.section.calibers' | translate }}</h4>
          <div class="pill-row" data-test="caliber-grid">
            @for (caliber of model.calibers; track caliber.id) {
              <nz-tag nzMode="closeable" (nzOnClose)="removeCaliber(caliber.id)">{{
                caliber.label
              }}</nz-tag>
            }
          </div>
          <div class="toolbar">
            <label class="field" for="ew-caliber">
              <span>{{ 'eyewear.field.caliberLabel' | translate }}</span>
              <input nz-input id="ew-caliber" placeholder="52□18-145" [(ngModel)]="caliberText" />
            </label>
            <button
              nz-button
              data-test="add-caliber"
              [disabled]="!caliberValid()"
              (click)="addCaliber()"
            >
              {{ 'eyewear.action.addCaliber' | translate }}
            </button>
          </div>

          <h4 class="section-title">{{ 'eyewear.section.colorways' | translate }}</h4>
          <nz-table #colors [nzData]="model.colorways" [nzShowPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'eyewear.column.code' | translate }}</th>
                <th>{{ 'eyewear.column.colorway' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (colorway of colors.data; track colorway.id) {
                <tr data-test="colorway-row">
                  <td>{{ colorway.code }}</td>
                  <td>{{ colorway.name }}</td>
                  <td>
                    <button nz-button nzSize="small" (click)="openColorwayForm(colorway)">
                      {{ 'eyewear.action.edit' | translate }}
                    </button>
                    <button nz-button nzSize="small" nzDanger (click)="removeColorway(colorway.id)">
                      {{ 'eyewear.action.delete' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <div class="toolbar">
            <button nz-button data-test="new-colorway" (click)="openColorwayForm(null)">
              {{ 'eyewear.action.newColorway' | translate }}
            </button>
          </div>

          <h4 class="section-title">{{ 'eyewear.section.generateMatrix' | translate }}</h4>
          <div class="form-grid">
            <label class="field" for="ew-lenses">
              <span>{{ 'eyewear.field.lensTypes' | translate }}</span>
              <nz-select nzId="ew-lenses" nzMode="multiple" [(ngModel)]="matrixLenses">
                @for (lens of lensCodes(); track lens) {
                  <nz-option
                    [nzValue]="lens"
                    [nzLabel]="'eyewear.lens.' + lens | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="ew-price">
              <span>{{ 'eyewear.field.unitPrice' | translate }}</span>
              <nz-input-number
                nzId="ew-price"
                [nzMin]="0"
                [(ngModel)]="matrixPrice"
              ></nz-input-number>
            </label>
          </div>
          <div class="toolbar">
            <button nz-button nzType="primary" data-test="generate-matrix" (click)="generate()">
              {{ 'eyewear.action.generateMatrix' | translate }}
            </button>
          </div>
          @if (store.lastMatrix(); as last) {
            <p class="hint" data-test="matrix-result">
              {{
                'eyewear.message.matrixResult'
                  | translate: { created: last.created, existing: last.existing }
              }}
            </p>
          }

          <h4 class="section-title">{{ 'eyewear.section.laserPreview' | translate }}</h4>
          <div class="form-grid">
            <label class="field" for="ew-prev-color">
              <span>{{ 'eyewear.column.colorway' | translate }}</span>
              <nz-select nzId="ew-prev-color" [(ngModel)]="previewColorway">
                @for (colorway of model.colorways; track colorway.id) {
                  <nz-option
                    [nzValue]="colorway.id"
                    [nzLabel]="colorway.code + ' ' + colorway.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="ew-prev-caliber">
              <span>{{ 'eyewear.column.caliber' | translate }}</span>
              <nz-select nzId="ew-prev-caliber" [(ngModel)]="previewCaliber">
                @for (caliber of model.calibers; track caliber.id) {
                  <nz-option [nzValue]="caliber.id" [nzLabel]="caliber.label"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="ew-prev-lens">
              <span>{{ 'eyewear.column.lens' | translate }}</span>
              <nz-select nzId="ew-prev-lens" nzAllowClear [(ngModel)]="previewLens">
                @for (lens of lensCodes(); track lens) {
                  <nz-option
                    [nzValue]="lens"
                    [nzLabel]="'eyewear.lens.' + lens | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
          <div class="toolbar">
            <button
              nz-button
              data-test="preview-laser"
              [disabled]="previewColorway === null || previewCaliber === null"
              (click)="previewLaser()"
            >
              {{ 'eyewear.action.previewLaser' | translate }}
            </button>
          </div>
          @if (store.preview(); as preview) {
            <p class="mono" data-test="laser-left">
              {{ 'eyewear.label.leftTemple' | translate }}: {{ preview.left }}
            </p>
            <p class="mono" data-test="laser-right">
              {{ 'eyewear.label.rightTemple' | translate }}: {{ preview.right }}
            </p>
          }
        </section>
      }
    </div>

    @if (store.detail()) {
      <h3 class="section-title">{{ 'eyewear.section.variants' | translate }}</h3>
      <nz-table #vars [nzData]="store.variants()" [nzPageSize]="25" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'eyewear.column.sku' | translate }}</th>
            <th>{{ 'eyewear.column.lens' | translate }}</th>
            <th>{{ 'eyewear.column.ean13' | translate }}</th>
            <th>{{ 'eyewear.column.udi' | translate }}</th>
            <th>{{ 'eyewear.column.hangtag' | translate }}</th>
            <th>{{ 'eyewear.column.stock' | translate }}</th>
            <th>{{ 'eyewear.column.price' | translate }}</th>
            <th>{{ 'eyewear.column.availability' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (variant of vars.data; track variant.id) {
            <tr data-test="variant-row">
              <td>{{ variant.sku }}</td>
              <td>{{ 'eyewear.lens.' + variant.lens_type | translate }}</td>
              <td class="mono">{{ variant.ean13 }}</td>
              <td class="mono">{{ variant.udi_payload }}</td>
              <td class="mono">{{ variant.hangtag_barcode }}</td>
              <td>
                <nz-input-number
                  [ngModel]="variant.stock_on_hand"
                  [nzMin]="0"
                  (ngModelChange)="setStock(variant, $event)"
                ></nz-input-number>
              </td>
              <td>{{ toNumber(variant.unit_price) | number: '1.2-2' }}</td>
              <td>
                <nz-tag [nzColor]="color(variant)">{{
                  'eyewear.availability.' + variant.availability | translate
                }}</nz-tag>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    <nz-modal
      [nzVisible]="modelFormOpen()"
      [nzTitle]="'eyewear.section.modelForm' | translate"
      [nzOkText]="'eyewear.action.save' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      [nzOkDisabled]="!canSaveModel()"
      nzWidth="760px"
      (nzOnOk)="saveModel()"
      (nzOnCancel)="modelFormOpen.set(false)"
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
          <label class="field" for="ew-code">
            <span>{{ 'eyewear.field.code' | translate }}</span>
            <input nz-input id="ew-code" [(ngModel)]="form.code" />
          </label>
          <label class="field" for="ew-name">
            <span>{{ 'eyewear.field.name' | translate }}</span>
            <input nz-input id="ew-name" [(ngModel)]="form.name" />
          </label>
          <label class="field" for="ew-brand">
            <span>{{ 'eyewear.field.brand' | translate }}</span>
            <input nz-input id="ew-brand" [(ngModel)]="form.brand" />
          </label>
          <label class="field" for="ew-collection">
            <span>{{ 'eyewear.field.collection' | translate }}</span>
            <input nz-input id="ew-collection" [(ngModel)]="form.collection" />
          </label>
          <label class="field" for="ew-form-class">
            <span>{{ 'eyewear.field.regulatoryClass' | translate }}</span>
            <nz-select nzId="ew-form-class" [(ngModel)]="form.regulatory_class">
              @for (value of classes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'eyewear.regulatoryClass.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-form-material">
            <span>{{ 'eyewear.field.material' | translate }}</span>
            <nz-select nzId="ew-form-material" [(ngModel)]="form.material">
              @for (value of materials; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'eyewear.material.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-udi">
            <span>{{ 'eyewear.field.basicUdiDi' | translate }}</span>
            <input nz-input id="ew-udi" [(ngModel)]="form.basic_udi_di" />
          </label>
          <label class="field" for="ew-eudamed">
            <span>{{ 'eyewear.field.eudamedReference' | translate }}</span>
            <input nz-input id="ew-eudamed" [(ngModel)]="form.eudamed_reference" />
          </label>
          <label class="field" for="ew-iso">
            <span>{{ 'eyewear.field.isoStandard' | translate }}</span>
            <input nz-input id="ew-iso" [(ngModel)]="form.iso_standard" />
          </label>
          <label class="field" for="ew-origin">
            <span>{{ 'eyewear.field.origin' | translate }}</span>
            <nz-select nzId="ew-origin" [(ngModel)]="form.country_of_origin">
              @for (value of origins; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'eyewear.origin.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-laser-left">
            <span>{{ 'eyewear.field.laserTemplateLeft' | translate }}</span>
            <input nz-input id="ew-laser-left" [(ngModel)]="form.laser_template_left" />
          </label>
          <label class="field" for="ew-laser-right">
            <span>{{ 'eyewear.field.laserTemplateRight' | translate }}</span>
            <input nz-input id="ew-laser-right" [(ngModel)]="form.laser_template_right" />
          </label>
          <label class="field" for="ew-active">
            <span>{{ 'eyewear.field.active' | translate }}</span>
            <nz-switch [(ngModel)]="form.is_active"></nz-switch>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="colorwayFormOpen()"
      [nzTitle]="'eyewear.section.colorwayForm' | translate"
      [nzOkText]="'eyewear.action.save' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      [nzOkDisabled]="colorwayForm.code.trim() === '' || colorwayForm.name.trim() === ''"
      (nzOnOk)="saveColorway()"
      (nzOnCancel)="colorwayFormOpen.set(false)"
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
          <label class="field" for="ew-cw-code">
            <span>{{ 'eyewear.field.code' | translate }}</span>
            <input nz-input id="ew-cw-code" [(ngModel)]="colorwayForm.code" />
          </label>
          <label class="field" for="ew-cw-name">
            <span>{{ 'eyewear.field.name' | translate }}</span>
            <input nz-input id="ew-cw-name" [(ngModel)]="colorwayForm.name" />
          </label>
          <label class="field" for="ew-cw-front">
            <span>{{ 'eyewear.field.frontColor' | translate }}</span>
            <input nz-input id="ew-cw-front" [(ngModel)]="colorwayForm.front_color" />
          </label>
          <label class="field" for="ew-cw-temple">
            <span>{{ 'eyewear.field.templeColor' | translate }}</span>
            <input nz-input id="ew-cw-temple" [(ngModel)]="colorwayForm.temple_color" />
          </label>
          <label class="field" for="ew-cw-img1">
            <span>{{ 'eyewear.field.frontImage' | translate }}</span>
            <input nz-input id="ew-cw-img1" [(ngModel)]="colorwayForm.front_image_url" />
          </label>
          <label class="field" for="ew-cw-img2">
            <span>{{ 'eyewear.field.threeQuarterImage' | translate }}</span>
            <input nz-input id="ew-cw-img2" [(ngModel)]="colorwayForm.three_quarter_image_url" />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class EyewearCollectionComponent implements OnInit {
  protected readonly store = inject(EwCollectionStore);
  private readonly lookup = inject(EwLookupStore);

  protected readonly classes = EW_REGULATORY_CLASSES;
  protected readonly materials = EW_MATERIALS;
  protected readonly origins = EW_ORIGINS;
  protected readonly toNumber = toNumber;

  protected readonly feedback = signal<EwFeedback | null>(null);
  protected readonly formError = signal<EwFeedback | null>(null);
  protected readonly modelFormOpen = signal(false);
  protected readonly colorwayFormOpen = signal(false);
  protected readonly lensCodes = computed(
    () => this.lookup.reference()?.lens_types.map((lens) => lens.code) ?? [],
  );

  protected search = '';
  protected classFilter: string | null = null;
  protected form: ModelForm = emptyModel();
  protected colorwayForm: ColorwayForm = emptyColorway();
  protected caliberText = '';
  protected matrixLenses: EwLensType[] = [];
  protected matrixPrice = 0;
  protected previewColorway: string | null = null;
  protected previewCaliber: string | null = null;
  protected previewLens: EwLensType | null = null;

  private editingModel: string | undefined;
  private editingColorway: string | undefined;

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.load()]);
  }

  protected reload(): Promise<void> {
    return this.store.load({
      search: this.search,
      regulatory_class: this.classFilter ?? undefined,
    });
  }

  protected color(variant: EwVariant): string {
    return availabilityColor(variant.availability);
  }

  protected caliberValid(): boolean {
    return parseCaliber(this.caliberText) !== null;
  }

  protected canSaveModel(): boolean {
    return (
      this.form.code.trim() !== '' && this.form.name.trim() !== '' && this.form.brand.trim() !== ''
    );
  }

  protected openModelForm(model: EwModel | null): void {
    this.editingModel = model?.id;
    this.formError.set(null);
    this.form =
      model === null
        ? emptyModel()
        : {
            code: model.code,
            name: model.name,
            brand: model.brand,
            collection: model.collection ?? '',
            regulatory_class: model.regulatory_class,
            material: model.material,
            basic_udi_di: model.basic_udi_di ?? '',
            eudamed_reference: model.eudamed_reference ?? '',
            iso_standard: model.iso_standard ?? '',
            country_of_origin: model.country_of_origin,
            laser_template_left: model.laser_template_left ?? '',
            laser_template_right: model.laser_template_right ?? '',
            is_active: model.is_active,
            notes: model.notes ?? '',
          };
    this.modelFormOpen.set(true);
  }

  protected async saveModel(): Promise<void> {
    const payload: EwModelPayload = {
      code: this.form.code.trim(),
      name: this.form.name.trim(),
      brand: this.form.brand.trim(),
      collection: blank(this.form.collection),
      regulatory_class: this.form.regulatory_class,
      material: this.form.material,
      basic_udi_di: blank(this.form.basic_udi_di),
      eudamed_reference: blank(this.form.eudamed_reference),
      iso_standard: blank(this.form.iso_standard),
      country_of_origin: this.form.country_of_origin,
      laser_template_left: blank(this.form.laser_template_left),
      laser_template_right: blank(this.form.laser_template_right),
      is_active: this.form.is_active,
      notes: blank(this.form.notes),
    };
    const outcome = await this.store.save(payload, this.editingModel);
    if (outcome.ok) {
      this.modelFormOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'eyewear.message.modelSaved'));
      await this.lookup.load(true);
    } else {
      this.formError.set(feedbackOf(outcome, ''));
    }
  }

  protected async removeModel(model: EwModel): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.remove(model.id), 'eyewear.message.modelDeleted'),
    );
    await this.lookup.load(true);
  }

  protected async addCaliber(): Promise<void> {
    const outcome = await this.store.addCaliber({ label: this.caliberText.trim() });
    this.feedback.set(feedbackOf(outcome, 'eyewear.message.caliberAdded'));
    if (outcome.ok) {
      this.caliberText = '';
    }
  }

  protected async removeCaliber(id: string): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.removeCaliber(id), 'eyewear.message.caliberRemoved'),
    );
  }

  protected openColorwayForm(colorway: EwColorway | null): void {
    this.editingColorway = colorway?.id;
    this.formError.set(null);
    this.colorwayForm =
      colorway === null
        ? emptyColorway()
        : {
            code: colorway.code,
            name: colorway.name,
            front_color: colorway.front_color ?? '',
            temple_color: colorway.temple_color ?? '',
            front_image_url: colorway.front_image_url ?? '',
            three_quarter_image_url: colorway.three_quarter_image_url ?? '',
            is_active: colorway.is_active,
          };
    this.colorwayFormOpen.set(true);
  }

  protected async saveColorway(): Promise<void> {
    const outcome = await this.store.saveColorway(
      {
        code: this.colorwayForm.code.trim(),
        name: this.colorwayForm.name.trim(),
        front_color: blank(this.colorwayForm.front_color),
        temple_color: blank(this.colorwayForm.temple_color),
        front_image_url: blank(this.colorwayForm.front_image_url),
        three_quarter_image_url: blank(this.colorwayForm.three_quarter_image_url),
        is_active: this.colorwayForm.is_active,
      },
      this.editingColorway,
    );
    if (outcome.ok) {
      this.colorwayFormOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'eyewear.message.colorwaySaved'));
    } else {
      this.formError.set(feedbackOf(outcome, ''));
    }
  }

  protected async removeColorway(id: string): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.removeColorway(id), 'eyewear.message.colorwayRemoved'),
    );
  }

  protected async generate(): Promise<void> {
    const outcome = await this.store.generate({
      lens_types: this.matrixLenses.length > 0 ? this.matrixLenses : undefined,
      unit_price: this.matrixPrice,
    });
    this.feedback.set(feedbackOf(outcome, 'eyewear.message.matrixGenerated'));
  }

  protected async previewLaser(): Promise<void> {
    if (this.previewColorway === null || this.previewCaliber === null) {
      return;
    }
    const outcome = await this.store.previewLaser({
      colorway_id: this.previewColorway,
      caliber_id: this.previewCaliber,
      lens_type: this.previewLens,
    });
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async setStock(variant: EwVariant, stock: number | null): Promise<void> {
    if (stock === null || stock === variant.stock_on_hand) {
      return;
    }
    const outcome = await this.store.patchVariant(variant.id, { stock_on_hand: stock });
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}
