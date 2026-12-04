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
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  RTI_AGING_BUCKETS,
  RtiApiService,
  RtiPickup,
  RtiPickupItem,
  RtiPortalDictionary,
  RtiStatement,
} from '@core';
import {
  freePeriodState,
  isoDate,
  pickupStatusColor,
  problemOf,
  quantityLabel,
  RtiProblem,
} from './rti.util';

/**
 * Account-less customer / carrier portal (route `/rti-portal/:token`): the containers that the counterparty holds with the free days left or overdue, and the
 * request of an empty pickup on the next truck route. The unguessable token of the e-mailed link is the credential. The texts are the RTI.PORTAL keys served by
 * the public dictionary endpoint of the API in the language of the request.
 */
@Component({
  selector: 'app-rti-portal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './rti.scss',
  template: `
    <main class="portal" data-test="portal">
      <h1>{{ t('TITLE') }}</h1>
      <p class="hint">{{ t('SUBTITLE') }}</p>

      <nz-spin [nzSpinning]="loading()">
        @if (failure(); as problem) {
          <nz-alert
            data-test="portal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.code === 'PORTAL_LINK_EXPIRED' ? t('EXPIRED') : t('INVALID')"
          ></nz-alert>
        }

        @if (statement(); as data) {
          <h2>{{ data.counterparty.name }}</h2>
          <p class="hint">{{ t('AS_OF') }} {{ data.as_of }}</p>

          @if (data.lines.length === 0) {
            <nz-alert
              nzType="info"
              nzShowIcon
              data-test="portal-empty"
              [nzMessage]="t('EMPTY')"
            ></nz-alert>
          } @else {
            <h3 class="section-title">{{ t('SUMMARY') }}</h3>
            <nz-table
              nzSize="small"
              data-test="portal-summary"
              [nzData]="data.summary"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ t('COL_TYPE') }}</th>
                  <th class="num">{{ t('COL_QUANTITY') }}</th>
                  <th class="num">{{ t('COL_STATUS') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of data.summary; track row.container_type_id) {
                  <tr>
                    <td>{{ row.container_type_code }} — {{ row.container_type_name }}</td>
                    <td class="num">{{ label(row.quantity) }}</td>
                    <td class="num" [class.overdue]="row.overdue_quantity > 0">
                      {{
                        row.overdue_quantity > 0
                          ? t('STATUS_OVERDUE') + ' (' + label(row.overdue_quantity) + ')'
                          : t('STATUS_WITHIN_FREE')
                      }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <h3 class="section-title">{{ t('AGING') }}</h3>
            <div class="kpi-grid" data-test="portal-aging">
              @for (bucket of buckets; track bucket) {
                <nz-card nzSize="small">
                  <nz-statistic
                    [nzTitle]="dictionary()['BUCKET_' + bucket.toUpperCase()] ?? bucket"
                    [nzValue]="label(data.aging[bucket])"
                  ></nz-statistic>
                </nz-card>
              }
            </div>

            <h3 class="section-title">{{ t('DETAIL') }}</h3>
            <nz-table
              nzSize="small"
              data-test="portal-lines"
              [nzData]="data.lines"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ t('COL_TYPE') }}</th>
                  <th>{{ t('COL_SERIAL') }}</th>
                  <th class="num">{{ t('COL_QUANTITY') }}</th>
                  <th>{{ t('COL_SINCE') }}</th>
                  <th>{{ t('COL_FREE_UNTIL') }}</th>
                  <th class="num">{{ t('COL_DAYS_LEFT') }}</th>
                  <th class="num">{{ t('COL_ACCRUED') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of data.lines; track line.movement_id) {
                  <tr>
                    <td>{{ line.container_type_code }}</td>
                    <td>{{ line.serial_number ?? '—' }}</td>
                    <td class="num">{{ label(line.quantity) }}</td>
                    <td>{{ line.since }}</td>
                    <td>{{ line.free_until ?? '—' }}</td>
                    <td
                      class="num"
                      [class.overdue]="state(line) === 'overdue'"
                      [class.ending]="state(line) === 'ending'"
                    >
                      {{ line.days_remaining }}
                    </td>
                    <td class="num">{{ line.accrued | number: '1.2-2' }} {{ line.currency }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <h3 class="section-title">{{ t('REQUEST_TITLE') }}</h3>
            @if (sent()) {
              <nz-alert
                class="feedback"
                data-test="portal-success"
                nzType="success"
                nzShowIcon
                [nzMessage]="t('SUCCESS')"
              ></nz-alert>
            }
            @if (problem(); as refusal) {
              <nz-alert
                class="feedback"
                data-test="portal-refusal"
                nzType="error"
                nzShowIcon
                [nzMessage]="refusal.detail ?? t('INVALID')"
              ></nz-alert>
            }
            <div class="form-grid" data-test="portal-form">
              <label class="field">
                <span>{{ t('FIELD_DATE') }}</span>
                <nz-date-picker
                  data-test="portal-date"
                  [ngModel]="date()"
                  (ngModelChange)="date.set($event)"
                ></nz-date-picker>
              </label>
              <label class="field">
                <span>{{ t('FIELD_WINDOW') }}</span>
                <input nz-input [ngModel]="window()" (ngModelChange)="window.set($event)" />
              </label>
              <label class="field wide">
                <span>{{ t('FIELD_NOTES') }}</span>
                <input nz-input [ngModel]="notes()" (ngModelChange)="notes.set($event)" />
              </label>
              @for (row of data.summary; track row.container_type_id) {
                @if (serialsOf(data, row.container_type_id).length > 0) {
                  <label class="field wide">
                    <span>{{ row.container_type_code }} — {{ t('FIELD_SERIALS') }}</span>
                    <nz-select
                      nzMode="multiple"
                      [attr.data-test]="'portal-serials-' + row.container_type_code"
                      [ngModel]="serials()[row.container_type_id] ?? []"
                      (ngModelChange)="setSerials(row.container_type_id, $event)"
                    >
                      @for (serial of serialsOf(data, row.container_type_id); track serial) {
                        <nz-option [nzValue]="serial" [nzLabel]="serial"></nz-option>
                      }
                    </nz-select>
                  </label>
                } @else {
                  <label class="field">
                    <span>{{ row.container_type_code }} — {{ t('FIELD_QUANTITY') }}</span>
                    <nz-input-number
                      [attr.data-test]="'portal-qty-' + row.container_type_code"
                      [nzMin]="0"
                      [nzMax]="row.quantity"
                      [ngModel]="quantities()[row.container_type_id] ?? null"
                      (ngModelChange)="setQuantity(row.container_type_id, $event)"
                    ></nz-input-number>
                  </label>
                }
              }
            </div>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="portal-submit"
              [nzLoading]="submitting()"
              [disabled]="!canSubmit()"
              (click)="submit()"
            >
              {{ t('SUBMIT') }}
            </button>
          }

          @if (pickups().length > 0) {
            <h3 class="section-title">{{ t('MY_REQUESTS') }}</h3>
            <nz-table
              nzSize="small"
              data-test="portal-requests"
              [nzData]="pickups()"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>#</th>
                  <th>{{ t('FIELD_DATE') }}</th>
                  <th>{{ t('COL_STATUS') }}</th>
                  <th>{{ t('COL_TYPE') }}</th>
                </tr>
              </thead>
              <tbody>
                @for (pickup of pickups(); track pickup.id) {
                  <tr>
                    <td>{{ pickup.request_number }}</td>
                    <td>{{ pickup.scheduled_for ?? pickup.requested_pickup_date }}</td>
                    <td>
                      <nz-tag [nzColor]="color(pickup)">{{
                        t('REQUEST_STATUS_' + pickup.status.toUpperCase())
                      }}</nz-tag>
                    </td>
                    <td>
                      @for (item of pickup.items; track item.container_type_id) {
                        <div>{{ item.container_type_code }} × {{ item.quantity }}</div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        }
      </nz-spin>
    </main>
  `,
})
export class RtiPortalComponent implements OnInit {
  private readonly api = inject(RtiApiService);
  private readonly route = inject(ActivatedRoute);

  protected readonly buckets = RTI_AGING_BUCKETS;
  protected readonly dictionary = signal<RtiPortalDictionary>({});
  protected readonly statement = signal<RtiStatement | null>(null);
  protected readonly pickups = signal<RtiPickup[]>([]);
  protected readonly loading = signal(true);
  protected readonly failure = signal<RtiProblem | null>(null);
  protected readonly problem = signal<RtiProblem | null>(null);
  protected readonly sent = signal(false);
  protected readonly submitting = signal(false);

  protected readonly date = signal<Date | null>(null);
  protected readonly window = signal('');
  protected readonly notes = signal('');
  protected readonly quantities = signal<Record<string, number | null>>({});
  protected readonly serials = signal<Record<string, string[]>>({});

  protected readonly state = freePeriodState;

  protected readonly canSubmit = computed(() => this.date() !== null && this.items().length > 0);

  private token = '';

  async ngOnInit(): Promise<void> {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    try {
      this.dictionary.set((await firstValueFrom(this.api.portalDictionary())).data);
    } catch {
      this.dictionary.set({});
    }
    try {
      this.statement.set((await firstValueFrom(this.api.portalStatement(this.token))).data);
      this.pickups.set((await firstValueFrom(this.api.portalPickups(this.token))).data);
    } catch (error) {
      this.failure.set(problemOf(error));
    }
    this.loading.set(false);
  }

  protected t(key: string): string {
    return this.dictionary()[key] ?? '';
  }

  protected label(value: number): string {
    return quantityLabel(value);
  }

  protected color(pickup: RtiPickup): ReturnType<typeof pickupStatusColor> {
    return pickupStatusColor(pickup.status);
  }

  protected serialsOf(data: RtiStatement, typeId: string): string[] {
    return data.lines
      .filter((line) => line.container_type_id === typeId && line.serial_number !== null)
      .map((line) => line.serial_number as string);
  }

  protected setQuantity(typeId: string, value: number | null): void {
    this.quantities.update((current) => ({ ...current, [typeId]: value }));
  }

  protected setSerials(typeId: string, value: string[]): void {
    this.serials.update((current) => ({ ...current, [typeId]: value }));
  }

  private items(): RtiPickupItem[] {
    const items: RtiPickupItem[] = [];
    for (const [typeId, serials] of Object.entries(this.serials())) {
      if (serials.length > 0) {
        items.push({ container_type_id: typeId, serials });
      }
    }
    for (const [typeId, quantity] of Object.entries(this.quantities())) {
      if ((quantity ?? 0) > 0) {
        items.push({ container_type_id: typeId, quantity });
      }
    }
    return items;
  }

  protected async submit(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }
    this.submitting.set(true);
    this.problem.set(null);
    this.sent.set(false);
    try {
      const created = (
        await firstValueFrom(
          this.api.portalRequestPickup(this.token, {
            requested_pickup_date: isoDate(this.date() as Date),
            preferred_time_window: this.window() === '' ? null : this.window(),
            notes: this.notes() === '' ? null : this.notes(),
            items: this.items(),
          }),
        )
      ).data;
      this.pickups.update((list) => [created, ...list]);
      this.sent.set(true);
      this.quantities.set({});
      this.serials.set({});
    } catch (error) {
      this.problem.set(problemOf(error));
    }
    this.submitting.set(false);
  }
}
