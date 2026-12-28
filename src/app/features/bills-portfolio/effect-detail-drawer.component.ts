import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { BpAttachment, BpEffect, BpScanSide, TranslateService } from '@core';
import { MoneyPipe, ResourceRow, TranslatePipe } from '@shared';
import { ResourceFormComponent } from '@shared/ui/resource-panel/resource-form.component';
import { Observable } from 'rxjs';
import { reportOutcome } from './bills-portfolio.notify';
import {
  actionsFor,
  EffectAction,
  kindColor,
  recoveryColor,
  stampColor,
  statusColor,
  toNumber,
} from './bills-portfolio.util';
import { EFFECT_DETAIL_FIELDS } from './effect-details-form';
import { PortfolioStore } from './portfolio.store';

/**
 * Detail of an effect: the instrument and its domiciliation, the stamp duty, the schedule items it settles, the front and back scans (preview and upload),
 * the cases (recall, unpaid, protest) and the immutable audit trail of every move with its Prima Nota entry. The contextual actions follow the moves the
 * state machine allows.
 */
@Component({
  selector: 'app-bp-effect-detail-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    RouterLink,
    TranslatePipe,
    NzButtonModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
    NzUploadModule,
    ResourceFormComponent,
  ],
  template: `
    <nz-drawer
      [nzVisible]="effect() !== null"
      nzPlacement="right"
      [nzWidth]="820"
      [nzTitle]="title()"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (effect(); as e) {
          <div class="tags">
            <nz-tag>{{ 'portfolio.effectType.' + e.effect_type | translate }}</nz-tag>
            <nz-tag>{{ 'portfolio.direction.' + e.direction | translate }}</nz-tag>
            <nz-tag [nzColor]="statusColor(e.status)">{{
              'portfolio.status.' + e.status | translate
            }}</nz-tag>
            @if (e.stamp_duty_status !== 'NON_DOVUTO') {
              <nz-tag [nzColor]="stampColor(e.stamp_duty_status)">{{
                'portfolio.stamp.' + e.stamp_duty_status | translate
              }}</nz-tag>
            }
          </div>

          <div class="actions">
            @for (action of actions(); track action) {
              @if (action !== 'details' && action !== 'scans') {
                <button
                  nz-button
                  type="button"
                  [nzType]="action === 'return' ? 'default' : 'primary'"
                  [nzDanger]="action === 'return'"
                  (click)="act.emit(action)"
                >
                  {{ 'portfolio.action.' + action | translate }}
                </button>
              }
            }
            @if (e.status === 'IN_PORTAFOGLIO') {
              <button nz-button type="button" data-test="effect-edit" (click)="editing.set(e)">
                {{ 'RES.ACTION.EDIT' | translate }}
              </button>
            }
            @if (e.direction === 'ATTIVO' && e.status === 'IN_PORTAFOGLIO') {
              <a
                nz-button
                [routerLink]="['/bills-portfolio/lists']"
                [queryParams]="{ effect: e.id }"
                >{{ 'portfolio.action.presentToBank' | translate }}</a
              >
            }
          </div>

          <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
            <nz-descriptions-item [nzTitle]="'portfolio.field.number' | translate">{{
              e.effect_number
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.amount' | translate">{{
              e.amount | money: e.currency
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.issueDate' | translate">{{
              e.issue_date
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.dueDate' | translate">{{
              e.due_date
            }}</nz-descriptions-item>
            <nz-descriptions-item
              [nzTitle]="
                (e.direction === 'ATTIVO' ? 'portfolio.field.customer' : 'portfolio.field.supplier')
                  | translate
              "
            >
              {{ (e.customer ?? e.supplier)?.name ?? '' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.paymentPlace' | translate">{{
              e.payment_place ?? ''
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.domicileBank' | translate">
              {{ e.domicile_bank_name ?? '' }} {{ e.abi ? 'ABI ' + e.abi : '' }}
              {{ e.cab ? 'CAB ' + e.cab : '' }} {{ e.swiss_iid ? 'IID ' + e.swiss_iid : '' }}
            </nz-descriptions-item>
            <nz-descriptions-item nzTitle="IBAN / BIC"
              >{{ e.iban ?? '' }} {{ e.bic ?? '' }}</nz-descriptions-item
            >
            <nz-descriptions-item [nzTitle]="'portfolio.field.drawer' | translate">{{
              e.drawer_name ?? ''
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.drawee' | translate">{{
              e.drawee_name ?? ''
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.payee' | translate">{{
              e.payee_name ?? ''
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'portfolio.field.valueDays' | translate">{{
              e.value_days
            }}</nz-descriptions-item>
            @if (
              e.effect_type === 'PAGHERO' ||
              e.effect_type === 'TRATTA_ACCETTATA' ||
              e.effect_type === 'CAMBIALE_PASSIVA'
            ) {
              <nz-descriptions-item [nzTitle]="'portfolio.field.stampExpected' | translate">
                {{ e.stamp_duty_expected | money: e.currency }} ({{ e.stamp_rate_per_mille }} ‰)
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'portfolio.field.stampDeclared' | translate">
                {{
                  e.stamp_duty_declared === null ? '' : (e.stamp_duty_declared | money: e.currency)
                }}
              </nz-descriptions-item>
            }
            @if (e.endorsed_to) {
              <nz-descriptions-item [nzTitle]="'portfolio.field.endorsedTo' | translate"
                >{{ e.endorsed_to.name }} · {{ e.endorsed_at }}</nz-descriptions-item
              >
            }
            @if (e.renewed_from_effect_id) {
              <nz-descriptions-item [nzTitle]="'portfolio.field.renewalInterest' | translate">{{
                e.renewal_interest_amount | money: e.currency
              }}</nz-descriptions-item>
            }
            @if (e.notes) {
              <nz-descriptions-item [nzTitle]="'portfolio.field.notes' | translate" [nzSpan]="2">{{
                e.notes
              }}</nz-descriptions-item>
            }
          </nz-descriptions>

          @if ((e.renewals ?? []).length > 0) {
            <h4>{{ 'portfolio.detail.renewals' | translate }}</h4>
            @for (renewal of e.renewals ?? []; track renewal.id) {
              <p>
                {{ renewal.protocol_number }} · {{ renewal.effect_number }} ·
                {{ renewal.amount | money: e.currency }} · {{ renewal.due_date }}
                <nz-tag>{{ 'portfolio.status.' + renewal.status | translate }}</nz-tag>
              </p>
            }
          }

          <h4>{{ 'portfolio.detail.scans' | translate }}</h4>
          <div class="scans">
            @for (scan of e.attachments ?? []; track scan.id) {
              <button nz-button nzSize="small" type="button" (click)="preview(e, scan)">
                {{ 'portfolio.side.' + scan.side | translate }} · {{ scan.original_name }}
              </button>
            } @empty {
              <span>{{ 'portfolio.detail.noScans' | translate }}</span>
            }
          </div>
          <div class="scans">
            <nz-upload
              [nzBeforeUpload]="beforeFront(e)"
              [nzShowUploadList]="false"
              nzAccept=".pdf,.png,.jpg,.jpeg"
            >
              <button nz-button nzSize="small" type="button">
                {{ 'portfolio.action.uploadFront' | translate }}
              </button>
            </nz-upload>
            <nz-upload
              [nzBeforeUpload]="beforeBack(e)"
              [nzShowUploadList]="false"
              nzAccept=".pdf,.png,.jpg,.jpeg"
            >
              <button nz-button nzSize="small" type="button">
                {{ 'portfolio.action.uploadBack' | translate }}
              </button>
            </nz-upload>
          </div>

          @if ((e.allocations ?? []).length > 0) {
            <h4>{{ 'portfolio.detail.allocations' | translate }}</h4>
            <nz-table
              #at
              [nzData]="e.allocations ?? []"
              nzSize="small"
              [nzShowPagination]="false"
              [nzFrontPagination]="false"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'portfolio.field.kind' | translate }}</th>
                  <th scope="col">{{ 'portfolio.field.amount' | translate }}</th>
                  <th scope="col">{{ 'portfolio.field.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of at.data; track row.id) {
                  <tr>
                    <td>{{ 'portfolio.allocation.' + row.kind | translate }}</td>
                    <td>{{ row.amount | money: e.currency }}</td>
                    <td>
                      <nz-tag [nzColor]="row.covered ? 'green' : 'default'">
                        {{
                          (row.covered
                            ? 'portfolio.allocation.covered'
                            : 'portfolio.allocation.released'
                          ) | translate
                        }}
                      </nz-tag>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }

          @if ((e.dossiers ?? []).length > 0) {
            <h4>{{ 'portfolio.detail.cases' | translate }}</h4>
            @for (dossier of e.dossiers ?? []; track dossier.id) {
              <p>
                {{ dossier.case_number }}
                <nz-tag [nzColor]="kindColor(dossier.kind)">{{
                  'portfolio.kind.' + dossier.kind | translate
                }}</nz-tag>
                <nz-tag [nzColor]="recoveryColor(dossier.recovery_status)">{{
                  'portfolio.recovery.' + dossier.recovery_status | translate
                }}</nz-tag>
                {{ dossier.total_recharged_amount | money: e.currency }}
              </p>
            }
          }

          <h4>{{ 'portfolio.detail.trail' | translate }}</h4>
          <nz-timeline>
            @for (event of e.events ?? []; track event.id) {
              <nz-timeline-item>
                <strong>{{ 'portfolio.event.' + event.event_type | translate }}</strong>
                · {{ event.occurred_at.slice(0, 10) }}
                @if (event.from_status !== event.to_status) {
                  ·
                  {{
                    (event.from_status
                      ? 'portfolio.status.' + event.from_status
                      : 'portfolio.detail.start'
                    ) | translate
                  }}
                  → {{ 'portfolio.status.' + event.to_status | translate }}
                }
                @if (event.amount !== null && toNumber(event.amount) > 0) {
                  · {{ event.amount | money: e.currency }}
                }
                @if (event.prima_nota_id) {
                  <nz-tag>{{ 'portfolio.detail.primaNota' | translate }}</nz-tag>
                }
                @if (event.notes) {
                  <div>{{ event.notes }}</div>
                }
              </nz-timeline-item>
            }
          </nz-timeline>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="editing() !== null"
      [nzTitle]="'RES.ACTION.EDIT' | translate"
      [nzFooter]="null"
      [nzWidth]="720"
      (nzOnCancel)="editing.set(null)"
    >
      <ng-container *nzModalContent>
        @if (editing(); as e) {
          <app-resource-form
            [fields]="detailFields"
            [initial]="rowOf(e)"
            [saveFn]="saveDetails"
            (saved)="onDetailsSaved()"
            (cancelled)="editing.set(null)"
          />
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .tags,
    .actions,
    .scans {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0 12px;
    }
  `,
})
export class EffectDetailDrawerComponent {
  private readonly store = inject(PortfolioStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly effect = input<BpEffect | null>(null);
  readonly closed = output<void>();
  readonly act = output<EffectAction>();

  protected readonly statusColor = statusColor;
  protected readonly stampColor = stampColor;
  protected readonly kindColor = kindColor;
  protected readonly recoveryColor = recoveryColor;
  protected readonly toNumber = toNumber;
  protected readonly detailFields = EFFECT_DETAIL_FIELDS;
  protected readonly editing = signal<BpEffect | null>(null);
  protected readonly saveDetails = (body: Record<string, unknown>): Observable<unknown> =>
    this.store.updateDetails(this.editing()?.id ?? '', body);
  protected readonly title = computed(() => this.effect()?.protocol_number ?? '');
  protected readonly actions = computed(() => {
    const effect = this.effect();
    return effect === null ? [] : actionsFor(effect);
  });

  protected rowOf(effect: BpEffect): ResourceRow {
    return { ...effect };
  }

  protected onDetailsSaved(): void {
    this.editing.set(null);
    this.message.success(this.translate.instant('RES.MSG.DONE'));
  }

  protected beforeFront(effect: BpEffect): (file: NzUploadFile) => boolean {
    return (file) => this.upload(effect, 'FRONT', file);
  }

  protected beforeBack(effect: BpEffect): (file: NzUploadFile) => boolean {
    return (file) => this.upload(effect, 'BACK', file);
  }

  private upload(effect: BpEffect, side: BpScanSide, file: NzUploadFile): boolean {
    const raw = file.originFileObj ?? (file as unknown as File);
    if (raw instanceof File) {
      void this.store
        .uploadScan(effect.id, side, raw)
        .then((outcome) =>
          reportOutcome(this.message, this.translate, outcome, 'portfolio.message.scanSaved'),
        );
    }
    return false;
  }

  protected async preview(effect: BpEffect, scan: BpAttachment): Promise<void> {
    const outcome = await this.store.previewScan(effect.id, scan);
    if (!outcome.ok) {
      reportOutcome(this.message, this.translate, outcome, 'portfolio.message.scanSaved');
    }
  }
}
