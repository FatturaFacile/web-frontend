import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { firstValueFrom } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IP_STATUSES,
  IP_TYPES,
  IpFamily,
  IpFamilyPayload,
  IpFiling,
  IpTimelineEvent,
  PermissionsService,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { EntityPickerComponent } from './entity-picker.component';
import { IpFeedbackService } from './ip-feedback.service';
import { IpLookupsService } from './ip-lookups.service';
import { SkuPickerComponent } from './sku-picker.component';
import {
  blankToNull,
  INTELLECTUAL_PROPERTY_MODULE,
  moneyEntries,
} from './intellectual-property.util';

/**
 * General information of an IP family: the master data, the priority timeline (priority date, filings, Paris and PCT deadlines,
 * publication, grant, opposition, expiry) and the catalog items the family protects, with the revenue they generate.
 */
@Component({
  selector: 'app-ip-family-general-panel',
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    EntityPickerComponent,
    SkuPickerComponent,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    NzTimelineModule,
  ],
  styleUrl: './ip-forms.scss',
  template: `
    <nz-spin [nzSpinning]="loading()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="grid">
          <label class="field" for="ipf-code">
            <span>{{ 'intellectualProperty.field.code' | translate }}</span>
            <input nz-input id="ipf-code" formControlName="code" maxlength="40" />
          </label>
          <label class="field span-all" for="ipf-title">
            <span>{{ 'intellectualProperty.field.title' | translate }}</span>
            <input nz-input id="ipf-title" formControlName="title" maxlength="255" />
          </label>
          <label class="field" for="ipf-type">
            <span>{{ 'intellectualProperty.field.ipType' | translate }}</span>
            <nz-select nzId="ipf-type" formControlName="ip_type">
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'intellectualProperty.ipType.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ipf-status">
            <span>{{ 'intellectualProperty.field.status' | translate }}</span>
            <nz-select nzId="ipf-status" formControlName="status">
              @for (status of statuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'intellectualProperty.status.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ipf-priority-date">
            <span>{{ 'intellectualProperty.field.earliestPriorityDate' | translate }}</span>
            <input
              nz-input
              id="ipf-priority-date"
              type="date"
              formControlName="earliest_priority_date"
            />
          </label>
          <label class="field" for="ipf-priority-country">
            <span>{{ 'intellectualProperty.field.priorityCountry' | translate }}</span>
            <input
              nz-input
              id="ipf-priority-country"
              formControlName="priority_country_code"
              maxlength="3"
            />
          </label>
          <label class="field" for="ipf-priority-number">
            <span>{{ 'intellectualProperty.field.priorityApplicationNumber' | translate }}</span>
            <input
              nz-input
              id="ipf-priority-number"
              formControlName="priority_application_number"
              maxlength="60"
            />
          </label>
          <label class="field" for="ipf-project">
            <span>{{ 'intellectualProperty.field.rdProject' | translate }}</span>
            <app-ip-entity-picker
              inputId="ipf-project"
              [lookup]="lookups.rdProjects"
              [value]="form.controls.rd_project_id.value"
              (valueChange)="form.controls.rd_project_id.setValue($event)"
            ></app-ip-entity-picker>
          </label>
          <label class="field span-all" for="ipf-abstract">
            <span>{{ 'intellectualProperty.field.abstract' | translate }}</span>
            <textarea
              nz-input
              id="ipf-abstract"
              rows="3"
              formControlName="abstract"
              maxlength="10000"
            ></textarea>
          </label>
        </div>
        @if (canWrite) {
          <div class="footer">
            @if (familyId()) {
              <button nz-button type="button" (click)="refreshDeadlines()">
                {{ 'intellectualProperty.action.refreshDeadlines' | translate }}
              </button>
            }
            <button nz-button nzType="primary" type="submit" [disabled]="form.invalid || saving()">
              {{ 'intellectualProperty.action.save' | translate }}
            </button>
          </div>
        }
      </form>

      @if (familyId()) {
        <div class="section-title">{{ 'intellectualProperty.family.timeline' | translate }}</div>
        @if (timeline().length > 0) {
          <nz-timeline>
            @for (event of timeline(); track $index) {
              <nz-timeline-item [nzColor]="event.passed ? 'green' : 'blue'">
                <strong>{{ event.date }}</strong>
                {{ 'intellectualProperty.timeline.' + event.type | translate }}
                @if (applicationOf(event); as application) {
                  <small class="muted">{{ application }}</small>
                }
                <nz-tag [nzColor]="event.passed ? 'green' : 'blue'">{{
                  (event.passed
                    ? 'intellectualProperty.timeline.passed'
                    : 'intellectualProperty.timeline.upcoming'
                  ) | translate
                }}</nz-tag>
              </nz-timeline-item>
            }
          </nz-timeline>
        } @else {
          <nz-empty
            [nzNotFoundContent]="'intellectualProperty.family.noTimeline' | translate"
          ></nz-empty>
        }

        <div class="section-title">
          {{ 'intellectualProperty.family.protectedProducts' | translate }}
        </div>
        <app-ip-sku-picker
          inputId="ipf-skus"
          [disabled]="!canWrite"
          [value]="skus()"
          (valueChange)="skus.set($event)"
        ></app-ip-sku-picker>
        @if (canWrite) {
          <div class="footer">
            <button nz-button type="button" [disabled]="saving()" (click)="saveSkus()">
              {{ 'intellectualProperty.action.linkProducts' | translate }}
            </button>
          </div>
        }
        <div class="section-title">
          {{ 'intellectualProperty.family.protectedRevenue' | translate }}
        </div>
        @for (entry of revenue(); track entry[0]) {
          <strong>{{ entry[1] | money: entry[0] }}</strong>
        } @empty {
          <span class="muted">{{ 'intellectualProperty.kpi.none' | translate }}</span>
        }
        <small class="muted">{{ 'intellectualProperty.kpi.trailingYear' | translate }}</small>
      }
    </nz-spin>
  `,
})
export class FamilyGeneralPanelComponent {
  private readonly api = inject(IntellectualPropertyApiService);
  private readonly feedback = inject(IpFeedbackService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly lookups = inject(IpLookupsService);

  readonly familyId = input<string | null>(null);
  /** The family was saved (created or updated). */
  readonly saved = output<IpFamily>();

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly types = IP_TYPES;
  readonly statuses = IP_STATUSES;

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly timeline = signal<IpTimelineEvent[]>([]);
  readonly filings = signal<IpFiling[]>([]);
  readonly skus = signal<string[]>([]);
  private readonly family = signal<IpFamily | null>(null);
  readonly revenue = computed(() => moneyEntries(this.family()?.protected_revenue));

  readonly form = this.fb.group({
    code: [''],
    title: ['', [Validators.required, Validators.maxLength(255)]],
    abstract: [''],
    ip_type: ['PATENT' as IpFamily['ip_type'], Validators.required],
    status: ['DRAFT' as IpFamily['status']],
    earliest_priority_date: [''],
    priority_country_code: [''],
    priority_application_number: [''],
    rd_project_id: [null as string | null],
  });

  constructor() {
    effect(() => {
      const id = this.familyId();
      untracked(() => void this.load(id));
    });
  }

  private async load(id: string | null): Promise<void> {
    if (id === null) {
      this.family.set(null);
      this.timeline.set([]);
      this.skus.set([]);
      this.form.reset();
      return;
    }
    this.loading.set(true);
    try {
      const [family, timeline, filings] = await Promise.all([
        firstValueFrom(this.api.getFamily(id)),
        firstValueFrom(this.api.getTimeline(id)),
        firstValueFrom(this.api.listFilings({ family_id: id })),
      ]);
      this.applyFamily(family.data);
      this.timeline.set(timeline.data);
      this.filings.set(filings.data);
    } catch {
      this.feedback.fail({
        ok: false,
        errorKey: 'intellectualProperty.error.generic',
        detail: null,
        errors: {},
      });
    } finally {
      this.loading.set(false);
    }
  }

  private applyFamily(family: IpFamily): void {
    this.family.set(family);
    this.skus.set(family.protected_product_skus ?? []);
    this.form.reset({
      code: family.code,
      title: family.title,
      abstract: family.abstract ?? '',
      ip_type: family.ip_type,
      status: family.status,
      earliest_priority_date: family.earliest_priority_date ?? '',
      priority_country_code: family.priority_country_code ?? '',
      priority_application_number: family.priority_application_number ?? '',
      rd_project_id: family.rd_project_id,
    });
  }

  applicationOf(event: IpTimelineEvent): string | null {
    return (
      this.filings().find((filing) => filing.id === event.filing_id)?.application_number ?? null
    );
  }

  payload(): IpFamilyPayload {
    const value = this.form.getRawValue();
    return {
      code: blankToNull(value.code),
      title: value.title.trim(),
      abstract: blankToNull(value.abstract),
      ip_type: value.ip_type,
      status: value.status,
      earliest_priority_date: blankToNull(value.earliest_priority_date),
      priority_country_code: blankToNull(value.priority_country_code)?.toUpperCase() ?? null,
      priority_application_number: blankToNull(value.priority_application_number),
      rd_project_id: value.rd_project_id,
    };
  }

  async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    this.saving.set(true);
    const id = this.familyId();
    const result = await this.feedback.attempt(
      id === null
        ? this.api.createFamily(this.payload())
        : this.api.updateFamily(id, this.payload()),
      'intellectualProperty.message.familySaved',
    );
    this.saving.set(false);
    if (result.data) {
      this.saved.emit(result.data);
      if (id !== null) {
        await this.load(id);
      }
    }
  }

  async saveSkus(): Promise<void> {
    const id = this.familyId();
    if (id === null) {
      return;
    }
    this.saving.set(true);
    const result = await this.feedback.attempt(
      this.api.linkProducts(id, this.skus()),
      'intellectualProperty.message.productsLinked',
    );
    this.saving.set(false);
    if (result.data) {
      await this.load(id);
    }
  }

  async refreshDeadlines(): Promise<void> {
    const id = this.familyId();
    if (id === null) {
      return;
    }
    this.saving.set(true);
    const result = await this.feedback.attempt(
      this.api.refreshDeadlines(id),
      'intellectualProperty.message.deadlinesRefreshed',
    );
    this.saving.set(false);
    if (result.data) {
      await this.load(id);
    }
  }
}
