import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MdmFieldValue, MdmMergeAudit } from '@core';
import { TranslatePipe } from '@shared';
import { MdmWizardStep, MdmWizardStore } from './master-data.stores';
import { displayValue, isBlank, takenFromOthers } from './master-data.util';

/**
 * Side-by-side master data merge wizard (modal): 1. choose the master record that survives and preview the documents that move, 2. resolve the
 * differing fields one by one (with "take all left / right"), 3. confirm the atomic merge and read the audit summary.
 */
@Component({
  selector: 'app-mdm-merge-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MdmWizardStore],
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzModalModule,
    NzSpinModule,
    NzStepsModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styles: `
    .steps {
      margin-bottom: 20px;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .help {
      margin: 0 0 12px;
      color: var(--ant-color-text-secondary, #666);
    }
    .cards {
      display: grid;
      gap: 12px;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    }
    .card {
      display: grid;
      gap: 8px;
      padding: 16px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 8px;
    }
    .card.survivor {
      border-color: var(--ant-color-primary, #1677ff);
      box-shadow: 0 0 0 1px var(--ant-color-primary, #1677ff);
    }
    .card label.pick {
      display: flex;
      gap: 8px;
      align-items: center;
      font-weight: 600;
    }
    .counts {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 2px 12px;
      margin: 0;
    }
    .counts dt {
      color: var(--ant-color-text-secondary, #666);
    }
    .counts dd {
      margin: 0;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      margin-bottom: 12px;
    }
    .choice {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .choice.empty {
      color: var(--ant-color-text-quaternary, #bfbfbf);
    }
    .ack {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-top: 16px;
    }
    .summary {
      margin: 12px 0 0;
      padding-left: 20px;
    }
  `,
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'MDM.UI.wizard.title' | translate"
      [nzFooter]="footer"
      nzWidth="1080px"
      [nzMaskClosable]="false"
      [nzClosable]="!store.merging()"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        @if (store.result() === null) {
          <nz-steps class="steps" [nzCurrent]="store.step()" nzSize="small">
            <nz-step [nzTitle]="'MDM.UI.wizard.step.select' | translate"></nz-step>
            <nz-step [nzTitle]="'MDM.UI.wizard.step.resolve' | translate"></nz-step>
            <nz-step [nzTitle]="'MDM.UI.wizard.step.confirm' | translate"></nz-step>
          </nz-steps>
        }

        @if (store.error(); as failure) {
          <nz-alert
            class="feedback"
            data-test="wizard-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.message ?? ('MDM.UI.wizard.error' | translate)"
          ></nz-alert>
        }

        @if (store.loading()) {
          <p data-test="wizard-loading"><nz-spin nzSimple nzSize="small"></nz-spin> {{ 'MDM.UI.wizard.loading' | translate }}</p>
        } @else if (store.result(); as result) {
          <nz-alert
            class="feedback"
            data-test="wizard-result"
            nzType="success"
            nzShowIcon
            [nzMessage]="'MDM.UI.wizard.result.title' | translate"
            [nzDescription]="'MDM.UI.wizard.result.summary' | translate: resultSummary(result)"
          ></nz-alert>
          @if (hasRetained(result)) {
            <nz-alert
              data-test="wizard-retained"
              nzType="info"
              nzShowIcon
              [nzMessage]="'MDM.UI.wizard.result.retained' | translate"
            ></nz-alert>
          }
        } @else if (store.partners().length < 2) {
          @if (store.error() === null) {
            <p data-test="wizard-min">{{ 'MDM.UI.wizard.minPartners' | translate }}</p>
          }
        } @else {
          @switch (store.step()) {
            @case (0) {
              <p class="help">{{ 'MDM.UI.wizard.select.help' | translate }}</p>
              <div class="cards">
                @for (entry of store.partners(); track entry.partner.id) {
                  <div class="card" data-test="partner-card" [class.survivor]="entry.partner.id === store.survivorId()">
                    <label class="pick" [for]="'mdm-survivor-' + entry.partner.id">
                      <input
                        type="radio"
                        name="mdm-survivor"
                        [id]="'mdm-survivor-' + entry.partner.id"
                        [checked]="entry.partner.id === store.survivorId()"
                        (change)="store.selectSurvivor(entry.partner.id)"
                      />
                      {{ entry.partner.display_name }}
                    </label>
                    @if (entry.partner.id === store.survivorId()) {
                      <nz-tag nzColor="blue">{{ 'MDM.UI.wizard.select.survivor' | translate }}</nz-tag>
                    } @else {
                      <nz-tag>{{ 'MDM.UI.wizard.select.absorbed' | translate }}</nz-tag>
                    }
                    <span class="help">{{ identifierOf(entry.fields) }}</span>
                    <strong>{{ 'MDM.UI.wizard.linked.title' | translate }}</strong>
                    <dl class="counts">
                      <dt>{{ 'MDM.UI.wizard.linked.invoices' | translate }}</dt>
                      <dd data-test="count-invoices">{{ entry.linked_documents.invoices }}</dd>
                      <dt>{{ 'MDM.UI.wizard.linked.orders' | translate }}</dt>
                      <dd data-test="count-orders">{{ entry.linked_documents.orders }}</dd>
                      <dt>{{ 'MDM.UI.wizard.linked.ledger' | translate }}</dt>
                      <dd data-test="count-ledger">{{ entry.linked_documents.ledger_entries }}</dd>
                      <dt>{{ 'MDM.UI.wizard.linked.contacts' | translate }}</dt>
                      <dd>{{ entry.linked_documents.contacts }}</dd>
                      <dt>{{ 'MDM.UI.wizard.linked.addresses' | translate }}</dt>
                      <dd>{{ entry.linked_documents.addresses }}</dd>
                      <dt>{{ 'MDM.UI.wizard.linked.other' | translate }}</dt>
                      <dd>{{ entry.linked_documents.other }}</dd>
                    </dl>
                  </div>
                }
              </div>
            }
            @case (1) {
              <p class="help">{{ 'MDM.UI.wizard.resolve.help' | translate }}</p>
              <div class="toolbar">
                <label for="mdm-only-diff">{{ 'MDM.UI.wizard.resolve.onlyDifferences' | translate }}</label>
                <nz-switch nzId="mdm-only-diff" [ngModel]="onlyDifferences()" (ngModelChange)="onlyDifferences.set($event)"></nz-switch>
              </div>
              @if (store.conflicts().length === 0) {
                <p data-test="no-conflicts">{{ 'MDM.UI.wizard.resolve.noConflicts' | translate }}</p>
              }
              <nz-table #matrix [nzData]="visibleRows()" [nzShowPagination]="false" nzSize="small" nzBordered>
                <thead>
                  <tr>
                    <th>{{ 'MDM.UI.wizard.resolve.field' | translate }}</th>
                    @for (entry of store.partners(); track entry.partner.id; let first = $first) {
                      <th>
                        {{ entry.partner.display_name }}
                        <button
                          nz-button
                          nzSize="small"
                          nzType="link"
                          [attr.data-test]="first ? 'take-all-left' : 'take-all-right'"
                          (click)="store.takeAll(entry.partner.id)"
                        >
                          {{ (first ? 'MDM.UI.wizard.resolve.takeAllLeft' : 'MDM.UI.wizard.resolve.takeAllRight') | translate }}
                        </button>
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of matrix.data; track row.field) {
                    <tr data-test="matrix-row">
                      <td>{{ 'MDM.UI.field.' + row.field | translate }}</td>
                      @for (entry of store.partners(); track entry.partner.id) {
                        <td>
                          @if (row.conflict) {
                            <label class="choice" [class.empty]="blank(row.values[entry.partner.id])">
                              <input
                                type="radio"
                                [name]="'mdm-field-' + row.field"
                                [checked]="choiceOf(row.field) === entry.partner.id"
                                [disabled]="blank(row.values[entry.partner.id])"
                                (change)="store.choose(row.field, entry.partner.id)"
                              />
                              {{ text(row.values[entry.partner.id]) || ('MDM.UI.wizard.resolve.empty' | translate) }}
                            </label>
                          } @else {
                            {{ text(row.values[entry.partner.id]) }}
                          }
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </nz-table>
              @if (hasIban()) {
                <p class="help">{{ 'MDM.UI.wizard.resolve.ibanMasked' | translate }}</p>
              }
            }
            @default {
              <nz-alert
                class="feedback"
                data-test="wizard-warning"
                nzType="warning"
                nzShowIcon
                [nzMessage]="'MDM.UI.wizard.confirm.warning' | translate"
              ></nz-alert>
              <strong>{{ 'MDM.UI.wizard.confirm.summary' | translate }}</strong>
              <ul class="summary">
                <li data-test="summary-keeps">{{ 'MDM.UI.wizard.confirm.keeps' | translate: { name: survivorName() } }}</li>
                <li data-test="summary-absorbs">{{ 'MDM.UI.wizard.confirm.absorbs' | translate: { names: absorbedNames() } }}</li>
                <li data-test="summary-fields">{{ 'MDM.UI.wizard.confirm.fieldsChosen' | translate: { count: fieldsTaken() } }}</li>
                <li data-test="summary-moved">
                  {{ 'MDM.UI.wizard.linked.invoices' | translate }}: {{ store.movedTotals().invoices }} ·
                  {{ 'MDM.UI.wizard.linked.orders' | translate }}: {{ store.movedTotals().orders }} ·
                  {{ 'MDM.UI.wizard.linked.ledger' | translate }}: {{ store.movedTotals().ledger_entries }}
                </li>
              </ul>
              <div class="ack">
                <input
                  type="checkbox"
                  id="mdm-merge-ack"
                  data-test="acknowledge"
                  [checked]="store.acknowledged()"
                  (change)="store.setAcknowledged(ack($event))"
                />
                <label for="mdm-merge-ack">{{ 'MDM.UI.wizard.confirm.acknowledge' | translate }}</label>
              </div>
            }
          }
        }
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      @if (store.result() !== null) {
        <button nz-button nzType="primary" data-test="close" (click)="finish()">
          {{ 'MDM.UI.wizard.action.close' | translate }}
        </button>
      } @else {
        <button nz-button data-test="cancel" [disabled]="store.merging()" (click)="close()">
          {{ 'MDM.UI.wizard.action.cancel' | translate }}
        </button>
        @if (store.step() > 0) {
          <button nz-button data-test="back" [disabled]="store.merging()" (click)="move(-1)">
            {{ 'MDM.UI.wizard.action.back' | translate }}
          </button>
        }
        @if (store.step() < 2) {
          <button nz-button nzType="primary" data-test="next" [disabled]="!store.canMerge()" (click)="move(1)">
            {{ 'MDM.UI.wizard.action.next' | translate }}
          </button>
        } @else {
          <button
            nz-button
            nzType="primary"
            nzDanger
            data-test="execute"
            [nzLoading]="store.merging()"
            [disabled]="!store.canMerge() || !store.acknowledged()"
            (click)="execute()"
          >
            {{ 'MDM.UI.wizard.action.execute' | translate }}
          </button>
        }
      }
    </ng-template>
  `,
})
export class MdmMergeWizardComponent {
  protected readonly store = inject(MdmWizardStore);

  readonly open = model(false);
  /** The partners to compare; the first one is the master until the user picks another. */
  readonly partnerIds = input<readonly string[]>([]);
  /** The merge was executed: the audit records, one per absorbed partner. */
  readonly merged = output<MdmMergeAudit[]>();

  protected readonly onlyDifferences = signal(true);

  protected readonly visibleRows = computed(() =>
    this.onlyDifferences() ? this.store.conflicts() : this.store.rows(),
  );

  protected readonly survivorName = computed(() => this.store.survivor()?.partner.display_name ?? '');
  protected readonly absorbedNames = computed(() => this.store.absorbed().map((p) => p.partner.display_name).join(', '));
  protected readonly fieldsTaken = computed(() => takenFromOthers(this.store.resolutions()));
  protected readonly hasIban = computed(() => this.visibleRows().some((row) => row.field === 'iban' || row.field === 'qr_iban'));

  constructor() {
    effect(() => {
      const open = this.open();
      const ids = this.partnerIds();
      untracked(() => {
        if (open && ids.length >= 2) {
          void this.store.load(ids);
        } else if (!open) {
          this.store.reset();
        }
      });
    });
  }

  protected blank(value: MdmFieldValue | undefined): boolean {
    return isBlank(value);
  }

  protected text(value: MdmFieldValue | undefined): string {
    return displayValue(value);
  }

  protected choiceOf(field: string): string | null {
    return this.store.choices()[field] ?? this.store.survivorId();
  }

  protected identifierOf(fields: Record<string, MdmFieldValue>): string {
    return [fields['vat_number'], fields['uid_number'], fields['fiscal_code'], fields['email'], fields['phone']]
      .filter((value) => !isBlank(value))
      .map(String)
      .join(' · ');
  }

  protected ack(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected resultSummary(result: readonly MdmMergeAudit[]): Record<string, number> {
    return {
      count: result.length,
      invoices: result.reduce((sum, r) => sum + r.reassigned_invoices_count, 0),
      orders: result.reduce((sum, r) => sum + r.reassigned_orders_count, 0),
      ledger: result.reduce((sum, r) => sum + r.reassigned_ledger_entries_count, 0),
    };
  }

  protected hasRetained(result: readonly MdmMergeAudit[]): boolean {
    return result.some((r) => Object.keys(r.reassigned_relations_summary.retained).length > 0);
  }

  protected move(delta: 1 | -1): void {
    const next = Math.max(0, Math.min(2, this.store.step() + delta)) as MdmWizardStep;
    this.store.goTo(next);
  }

  protected close(): void {
    if (!this.store.merging()) {
      this.open.set(false);
    }
  }

  protected async execute(): Promise<void> {
    const outcome = await this.store.execute();
    if (outcome.ok) {
      const result = this.store.result();
      if (result !== null) {
        this.merged.emit(result);
      }
    }
  }

  protected finish(): void {
    this.open.set(false);
  }

}
