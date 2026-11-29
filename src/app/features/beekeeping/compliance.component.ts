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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BE_BOTANICAL_ORIGINS,
  BE_COUNTRIES,
  BE_MOVEMENT_KINDS,
  BE_MOVEMENT_SUBJECTS,
  BeCensus,
  BeCountry,
  BeMovement,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import { ComplianceStore } from './compliance.store';
import {
  BEEKEEPING_MODULE,
  BeOutcome,
  emptyMovementForm,
  isMovementFormValid,
  MovementFormValue,
  movementPayloadOf,
  movementStatusColor,
  saveFile,
  selectableYears,
} from './beekeeping.util';

/**
 * BDA / cantonal compliance (Mod 296): the annual overwintering census (draft, PDF, CSV, XML, submission reference) and the
 * nomadism, sale and purchase movements with their accompanying document (Allegato C BDA, Begleitdokument / Verkehrsschein).
 */
@Component({
  selector: 'app-bee-compliance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [BeekeepingStore, ComplianceStore],
  styles: [BEEKEEPING_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BEEKEEPING_COMPLIANCE' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as failure) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="failure.errorKey ?? '' | translate: failure.context"
        [nzDescription]="failure.detail ?? ''"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'beekeeping.compliance.censusTab' | translate">
          @if (canWrite) {
            <div class="toolbar">
              <label class="field" for="bee-cs-year">
                <span>{{ 'beekeeping.field.censusYear' | translate }}</span>
                <nz-select
                  nzId="bee-cs-year"
                  [ngModel]="censusYear()"
                  (ngModelChange)="censusYear.set($event)"
                >
                  @for (year of years; track year) {
                    <nz-option [nzValue]="year" [nzLabel]="'' + year"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="bee-cs-country">
                <span>{{ 'beekeeping.field.country' | translate }}</span>
                <nz-select
                  nzId="bee-cs-country"
                  [ngModel]="censusCountry()"
                  (ngModelChange)="censusCountry.set($event)"
                >
                  @for (country of countries; track country) {
                    <nz-option
                      [nzValue]="country"
                      [nzLabel]="'beekeeping.country.' + country | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <button
                nz-button
                nzType="primary"
                type="button"
                [nzLoading]="store.saving()"
                (click)="generateCensus()"
              >
                {{ 'beekeeping.compliance.generateCensus' | translate }}
              </button>
            </div>
          }
          <nz-table #censusTable nzSize="small" [nzData]="store.census()" [nzPageSize]="10">
            <thead>
              <tr>
                <th scope="col">{{ 'beekeeping.field.censusYear' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.country' | translate }}</th>
                <th scope="col">{{ 'beekeeping.column.window' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.hives' | translate }}</th>
                <th scope="col">{{ 'beekeeping.column.nuclei' | translate }}</th>
                <th scope="col">{{ 'beekeeping.column.status' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (row of censusTable.data; track row.id) {
                <tr>
                  <th scope="row">{{ row.census_year }}</th>
                  <td>{{ 'beekeeping.country.' + row.country | translate }}</td>
                  <td>
                    {{ row.window_start }} → {{ row.window_end }}
                    @if (row.in_window) {
                      <nz-tag nzColor="green">{{
                        'beekeeping.compliance.windowOpen' | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>{{ row.total_hives }}</td>
                  <td>{{ row.total_nuclei }}</td>
                  <td>
                    <nz-tag [nzColor]="row.status === 'submitted' ? 'green' : 'gold'">{{
                      'beekeeping.censusStatus.' + row.status | translate
                    }}</nz-tag>
                  </td>
                  <td class="actions">
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      (click)="downloadCensus(row, 'pdf')"
                    >
                      PDF
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      (click)="downloadCensus(row, 'csv')"
                    >
                      CSV
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      (click)="downloadCensus(row, 'xml')"
                    >
                      XML
                    </button>
                    @if (canWrite && row.status === 'draft') {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        type="button"
                        (click)="askSubmit(row)"
                      >
                        {{ 'beekeeping.compliance.submit' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (store.census().length === 0) {
            <nz-empty
              [nzNotFoundContent]="'beekeeping.compliance.censusEmpty' | translate"
            ></nz-empty>
          }
        </nz-tab>

        <nz-tab [nzTitle]="'beekeeping.compliance.movementsTab' | translate">
          @if (canWrite) {
            <nz-card nzSize="small" [nzTitle]="'beekeeping.compliance.newMovement' | translate">
              <div class="grid">
                <label class="field" for="bee-mv-kind">
                  <span>{{ 'beekeeping.field.kind' | translate }}</span>
                  <nz-select
                    nzId="bee-mv-kind"
                    [ngModel]="movement().kind"
                    (ngModelChange)="patch({ kind: $event })"
                  >
                    @for (kind of kinds; track kind) {
                      <nz-option
                        [nzValue]="kind"
                        [nzLabel]="'beekeeping.movementKind.' + kind | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="bee-mv-origin">
                  <span>{{ 'beekeeping.field.originApiary' | translate }}</span>
                  <nz-select
                    nzId="bee-mv-origin"
                    [ngModel]="movement().origin_apiary_id"
                    (ngModelChange)="patch({ origin_apiary_id: $event })"
                  >
                    @for (option of store2.apiaryOptions(); track option.value) {
                      <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
                    }
                  </nz-select>
                </label>
                @if (movement().kind === 'nomadism') {
                  <label class="field" for="bee-mv-dest">
                    <span>{{ 'beekeeping.field.destinationApiary' | translate }}</span>
                    <nz-select
                      nzId="bee-mv-dest"
                      nzAllowClear
                      [ngModel]="movement().destination_apiary_id"
                      (ngModelChange)="patch({ destination_apiary_id: $event ?? null })"
                    >
                      @for (option of store2.apiaryOptions(); track option.value) {
                        <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
                      }
                    </nz-select>
                  </label>
                  <label class="field" for="bee-mv-label">
                    <span>{{ 'beekeeping.field.destinationLabel' | translate }}</span>
                    <input
                      nz-input
                      id="bee-mv-label"
                      [ngModel]="movement().destination_label"
                      (ngModelChange)="patch({ destination_label: $event })"
                    />
                  </label>
                  <label class="field" for="bee-mv-flora">
                    <span>{{ 'beekeeping.field.targetFlora' | translate }}</span>
                    <nz-select
                      nzId="bee-mv-flora"
                      [ngModel]="movement().target_flora"
                      (ngModelChange)="patch({ target_flora: $event })"
                    >
                      @for (origin of origins; track origin) {
                        <nz-option
                          [nzValue]="origin"
                          [nzLabel]="'beekeeping.origin.' + origin | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                } @else {
                  <label class="field" for="bee-mv-counterpart">
                    <span>{{ 'beekeeping.field.counterpart' | translate }}</span>
                    <input
                      nz-input
                      id="bee-mv-counterpart"
                      [ngModel]="movement().counterpart"
                      (ngModelChange)="patch({ counterpart: $event })"
                    />
                  </label>
                }
                <label class="field" for="bee-mv-subject">
                  <span>{{ 'beekeeping.field.subject' | translate }}</span>
                  <nz-select
                    nzId="bee-mv-subject"
                    [ngModel]="movement().subject"
                    (ngModelChange)="patch({ subject: $event })"
                  >
                    @for (subject of subjects; track subject) {
                      <nz-option
                        [nzValue]="subject"
                        [nzLabel]="'beekeeping.movementSubject.' + subject | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="bee-mv-qty">
                  <span>{{ 'beekeeping.field.quantity' | translate }}</span>
                  <nz-input-number
                    id="bee-mv-qty"
                    [nzMin]="1"
                    [nzMax]="2000"
                    [ngModel]="movement().quantity"
                    (ngModelChange)="patch({ quantity: $event ?? 1 })"
                  />
                </label>
                <label class="field" for="bee-mv-plate">
                  <span>{{ 'beekeeping.field.vehiclePlate' | translate }}</span>
                  <input
                    nz-input
                    id="bee-mv-plate"
                    [ngModel]="movement().vehicle_plate"
                    (ngModelChange)="patch({ vehicle_plate: $event })"
                  />
                </label>
                <label class="field" for="bee-mv-departure">
                  <span>{{ 'beekeeping.field.departureDate' | translate }}</span>
                  <input
                    nz-input
                    id="bee-mv-departure"
                    type="date"
                    [ngModel]="movement().departure_date"
                    (ngModelChange)="patch({ departure_date: $event })"
                  />
                </label>
                <label class="field" for="bee-mv-return">
                  <span>{{ 'beekeeping.field.returnDate' | translate }}</span>
                  <input
                    nz-input
                    id="bee-mv-return"
                    type="date"
                    [ngModel]="movement().return_date"
                    (ngModelChange)="patch({ return_date: $event })"
                  />
                </label>
              </div>
              <div class="actions">
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  [disabled]="!movementValid() || store.saving()"
                  [nzLoading]="store.saving()"
                  (click)="createMovement()"
                >
                  {{ 'beekeeping.compliance.planMovement' | translate }}
                </button>
              </div>
            </nz-card>
          }
          <nz-table
            #movementTable
            nzSize="small"
            class="section"
            [nzData]="store.movements()"
            [nzPageSize]="15"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'beekeeping.field.documentNumber' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.kind' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.subject' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.departureDate' | translate }}</th>
                <th scope="col">{{ 'beekeeping.column.status' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (row of movementTable.data; track row.id) {
                <tr>
                  <th scope="row">{{ row.document_number }}</th>
                  <td>{{ 'beekeeping.movementKind.' + row.kind | translate }}</td>
                  <td>
                    {{ 'beekeeping.movementSubject.' + row.subject | translate }} ×
                    {{ row.quantity }}
                  </td>
                  <td>{{ row.departure_date }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(row.status)">{{
                      'beekeeping.movementStatus.' + row.status | translate
                    }}</nz-tag>
                  </td>
                  <td class="actions">
                    <button nz-button nzSize="small" type="button" (click)="downloadMovement(row)">
                      {{ 'beekeeping.compliance.document' | translate }}
                    </button>
                    @if (canWrite && row.status === 'planned') {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        (click)="setStatus(row, 'in_transit')"
                      >
                        {{ 'beekeeping.compliance.depart' | translate }}
                      </button>
                    }
                    @if (canWrite && row.status === 'in_transit') {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        (click)="setStatus(row, 'completed')"
                      >
                        {{ 'beekeeping.compliance.arrive' | translate }}
                      </button>
                    }
                    @if (canWrite && (row.status === 'planned' || row.status === 'in_transit')) {
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        (click)="setStatus(row, 'cancelled')"
                      >
                        {{ 'beekeeping.action.cancel' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal
      [nzVisible]="submitting() !== null"
      [nzTitle]="'beekeeping.compliance.submit' | translate"
      [nzOkText]="'beekeeping.action.save' | translate"
      (nzOnOk)="submit()"
      (nzOnCancel)="submitting.set(null)"
    >
      <ng-container *nzModalContent>
        <label class="field" for="bee-cs-ref">
          <span>{{ 'beekeeping.field.submissionReference' | translate }}</span>
          <input
            nz-input
            id="bee-cs-ref"
            [ngModel]="reference()"
            (ngModelChange)="reference.set($event)"
          />
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class ComplianceComponent implements OnInit {
  readonly store = inject(ComplianceStore);
  readonly store2 = inject(BeekeepingStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  readonly canWrite = inject(PermissionsService).canWrite(BEEKEEPING_MODULE);

  readonly years = selectableYears();
  readonly countries = BE_COUNTRIES;
  readonly kinds = BE_MOVEMENT_KINDS;
  readonly subjects = BE_MOVEMENT_SUBJECTS;
  readonly origins = BE_BOTANICAL_ORIGINS;
  readonly statusColor = movementStatusColor;

  readonly censusYear = signal(new Date().getFullYear());
  readonly censusCountry = signal<BeCountry>('IT');
  readonly movement = signal<MovementFormValue>(emptyMovementForm());
  readonly movementValid = computed(() => isMovementFormValid(this.movement()));
  readonly feedback = signal<BeOutcome | null>(null);
  readonly submitting = signal<BeCensus | null>(null);
  readonly reference = signal('');

  ngOnInit(): void {
    void this.store.load();
    void this.store2.loadApiaries();
  }

  patch(change: Partial<MovementFormValue>): void {
    this.movement.update((form) => ({ ...form, ...change }));
  }

  private settle(result: BeOutcome, successKey: string): boolean {
    this.feedback.set(result.ok ? null : result);
    if (result.ok) {
      this.message.success(this.i18n.instant(successKey));
    }
    return result.ok;
  }

  async generateCensus(): Promise<void> {
    this.settle(
      await this.store.generateCensus(this.censusYear(), this.censusCountry()),
      'beekeeping.message.censusGenerated',
    );
  }

  askSubmit(row: BeCensus): void {
    this.reference.set('');
    this.submitting.set(row);
  }

  async submit(): Promise<void> {
    const census = this.submitting();
    if (census === null) {
      return;
    }
    const reference = this.reference().trim();
    if (
      this.settle(
        await this.store.submitCensus(census.id, reference === '' ? null : reference),
        'beekeeping.message.censusSubmitted',
      )
    ) {
      this.submitting.set(null);
    }
  }

  async downloadCensus(row: BeCensus, format: 'pdf' | 'csv' | 'xml'): Promise<void> {
    const result =
      format === 'pdf'
        ? await this.store.downloadCensusPdf(row.id, this.i18n.currentLanguage())
        : await this.store.exportCensus(row.id, format);
    if (result.ok && result.value) {
      saveFile(result.value, `census-${row.country}-${row.census_year}.${format}`);
    } else {
      this.feedback.set(result);
    }
  }

  async createMovement(): Promise<void> {
    if (!this.movementValid()) {
      return;
    }
    if (
      this.settle(
        await this.store.createMovement(movementPayloadOf(this.movement())),
        'beekeeping.message.movementCreated',
      )
    ) {
      this.movement.set(emptyMovementForm());
    }
  }

  async setStatus(
    row: BeMovement,
    status: 'in_transit' | 'completed' | 'cancelled',
  ): Promise<void> {
    this.settle(await this.store.changeStatus(row.id, status), 'beekeeping.message.saved');
  }

  async downloadMovement(row: BeMovement): Promise<void> {
    const result = await this.store.downloadMovementDocument(row.id, this.i18n.currentLanguage());
    if (result.ok && result.value) {
      saveFile(result.value, `${row.document_number}.pdf`);
    } else {
      this.feedback.set(result);
    }
  }
}
