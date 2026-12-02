import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadModule, NzUploadXHRArgs } from 'ng-zorro-antd/upload';
import { from, Subscription } from 'rxjs';
import {
  CI_ATTACHMENT_KINDS,
  CI_MANUAL_COST_TYPES,
  CiAttachmentKind,
  CiClaimAttachment,
  CiClaimCost,
  CiClaimCostPayload,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { ClaimDossierStore } from './claim-dossier.store';
import { CiFeedback } from './ci-feedback';
import {
  checkSettlement,
  CiOutcome,
  claimActions,
  claimStatusColor,
  claimTimelineIndex,
  enumKey,
  todayParam,
} from './corporate-insurance.util';

type DossierModal = 'appraise' | 'approve' | 'reject' | 'settle' | 'cost';

/**
 * The claim dossier (Mod 225): the progress timeline, the financials, the deductible and uncovered share breakdown, the cost ledger, the documents and the
 * actions by status (appraisal, approval, rejection, and the indemnity receipt that posts to the accounting).
 */
@Component({
  selector: 'app-ci-claim-dossier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzDividerModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    NzUploadModule,
  ],
  providers: [ClaimDossierStore],
  template: `
    <nz-drawer
      [nzVisible]="claimId() !== null"
      nzPlacement="right"
      [nzWidth]="960"
      [nzTitle]="
        store.claim()?.dossier_code ?? ('corporate_insurance.label.dossier_code' | translate)
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (store.error(); as key) {
          <nz-alert
            nzType="error"
            nzShowIcon
            nzCloseable
            [nzMessage]="key | translate"
            (nzOnClose)="store.clearError()"
          ></nz-alert>
        }
        <nz-spin [nzSpinning]="store.loading() || store.busy()">
          @if (store.claim(); as claim) {
            <p>
              <nz-tag [nzColor]="statusColor(claim.status)">{{
                enumKey('claim_status', claim.status) | translate
              }}</nz-tag>
              <nz-tag>{{ enumKey('claim_direction', claim.direction) | translate }}</nz-tag>
              @if (claim.policy) {
                <span>{{ claim.policy.policy_number }} · {{ claim.policy.insurer_name }}</span>
              }
            </p>

            <nz-steps
              [nzCurrent]="timeline()"
              [nzStatus]="claim.status === 'REJECTED' ? 'error' : 'process'"
              nzSize="small"
              [attr.aria-label]="'corporate_insurance.label.timeline' | translate"
            >
              <nz-step
                [nzTitle]="'corporate_insurance.label.timeline_opened' | translate"
                [nzDescription]="claim.created_at?.slice(0, 10) ?? ''"
              ></nz-step>
              <nz-step
                [nzTitle]="'corporate_insurance.label.timeline_appraisal' | translate"
                [nzDescription]="claim.appraisal_date ?? ''"
              ></nz-step>
              <nz-step
                [nzTitle]="'corporate_insurance.label.timeline_approved' | translate"
                [nzDescription]="claim.approved_at ?? ''"
              ></nz-step>
              <nz-step
                [nzTitle]="'corporate_insurance.label.timeline_settled' | translate"
                [nzDescription]="claim.closed_at ?? ''"
              ></nz-step>
            </nz-steps>

            @if (claim.status === 'REJECTED') {
              <nz-alert
                class="gap"
                nzType="error"
                nzShowIcon
                [nzMessage]="
                  ('corporate_insurance.label.rejection_reason' | translate) +
                  ': ' +
                  (claim.rejection_reason ?? '')
                "
              ></nz-alert>
            }

            <div class="actions">
              @if (actions().appraise) {
                <button nz-button (click)="openAppraise()">
                  {{ 'corporate_insurance.action.appraise' | translate }}
                </button>
              }
              @if (actions().approve) {
                <button nz-button nzType="primary" (click)="openModal('approve')">
                  {{ 'corporate_insurance.action.approve' | translate }}
                </button>
              }
              @if (actions().reject) {
                <button nz-button nzDanger (click)="openModal('reject')">
                  {{ 'corporate_insurance.action.reject' | translate }}
                </button>
              }
              @if (actions().settle) {
                <button nz-button nzType="primary" (click)="openSettle()">
                  {{ 'corporate_insurance.action.settle_indemnity' | translate }}
                </button>
              }
            </div>

            <nz-descriptions
              class="gap"
              nzBordered
              nzSize="small"
              [nzColumn]="{ xxl: 3, xl: 3, lg: 2, md: 2, sm: 1, xs: 1 }"
            >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.event_date' | translate"
                >{{ claim.event_date }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.notified_at' | translate"
                >{{ claim.notified_at }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.claim_number' | translate"
                >{{ claim.claim_number }}</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'corporate_insurance.label.asset' | translate">{{
                claim.asset_label
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'corporate_insurance.label.location' | translate">{{
                claim.location
              }}</nz-descriptions-item>
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.loss_adjuster' | translate"
                >{{ claim.loss_adjuster_name }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.authority_report' | translate"
                [nzSpan]="3"
              >
                {{ claim.authority_report.authority }} {{ claim.authority_report.number }}
                {{ claim.authority_report.date }}
              </nz-descriptions-item>
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.description' | translate"
                [nzSpan]="3"
                >{{ claim.description }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.initial_damage_estimate' | translate"
                >{{ claim.initial_damage_estimate | money: claim.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.appraisal_recognized_amount' | translate"
                >{{
                  claim.appraisal_recognized_amount | money: claim.currency
                }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.deductible_applied' | translate"
                >{{ claim.deductible_applied | money: claim.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.uncovered_applied' | translate"
                >{{ claim.uncovered_applied | money: claim.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.net_indemnity_expected' | translate"
                >{{ claim.net_indemnity_expected | money: claim.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.indemnity_collected' | translate"
                >{{ claim.indemnity_collected | money: claim.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.indemnity_outstanding' | translate"
                >{{ claim.indemnity_outstanding | money: claim.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.repair_cost_total' | translate"
                >{{ claim.repair_cost_total | money: claim.currency }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'corporate_insurance.label.appraisal_fee_total' | translate"
                >{{ claim.appraisal_fee_total | money: claim.currency }}</nz-descriptions-item
              >
            </nz-descriptions>

            @if (store.breakdown(); as breakdown) {
              <h4 class="section">
                {{ 'corporate_insurance.label.deductible_breakdown' | translate }}
              </h4>
              <nz-descriptions
                nzBordered
                nzSize="small"
                [nzColumn]="{ xxl: 3, xl: 3, lg: 2, md: 2, sm: 1, xs: 1 }"
              >
                <nz-descriptions-item
                  [nzTitle]="'corporate_insurance.label.recognized' | translate"
                  >{{ breakdown.recognized | money: claim.currency }}</nz-descriptions-item
                >
                <nz-descriptions-item
                  [nzTitle]="'corporate_insurance.label.deductible_applied' | translate"
                  >{{ breakdown.deductible | money: claim.currency }}</nz-descriptions-item
                >
                <nz-descriptions-item
                  [nzTitle]="'corporate_insurance.label.uncovered_applied' | translate"
                  >{{ breakdown.uncovered | money: claim.currency }}</nz-descriptions-item
                >
                <nz-descriptions-item
                  [nzTitle]="'corporate_insurance.label.retained_total' | translate"
                  >{{ breakdown.retained | money: claim.currency }}</nz-descriptions-item
                >
                <nz-descriptions-item [nzTitle]="'corporate_insurance.label.limit' | translate">
                  {{ breakdown.limit | money: claim.currency }}
                  @if (breakdown.limit_applied) {
                    <nz-tag nzColor="gold">{{
                      'corporate_insurance.label.limit_applied' | translate
                    }}</nz-tag>
                  }
                </nz-descriptions-item>
                <nz-descriptions-item
                  [nzTitle]="'corporate_insurance.label.net_indemnity_expected' | translate"
                  >{{ breakdown.net_indemnity | money: claim.currency }}</nz-descriptions-item
                >
              </nz-descriptions>
            }

            <nz-divider
              nzOrientation="left"
              [nzText]="'corporate_insurance.label.cost_ledger' | translate"
            ></nz-divider>
            @if (actions().addCost) {
              <button nz-button nzSize="small" (click)="openCost()">
                {{ 'corporate_insurance.action.add_cost' | translate }}
              </button>
            }
            @if ((claim.costs ?? []).length === 0) {
              <nz-empty
                [nzNotFoundContent]="'corporate_insurance.label.no_costs' | translate"
              ></nz-empty>
            } @else {
              <nz-table
                #costs
                nzSize="small"
                nzTableLayout="auto"
                [nzData]="claim.costs ?? []"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ 'corporate_insurance.label.cost_date' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.cost_type' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.description' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.cost_amount' | translate }}</th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.document_reference' | translate }}
                    </th>
                    <th scope="col">{{ 'corporate_insurance.label.journal_entry' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.actions' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (cost of costs.data; track cost.id) {
                    <tr>
                      <td>{{ cost.cost_date }}</td>
                      <td>{{ enumKey('claim_cost_type', cost.cost_type) | translate }}</td>
                      <td>{{ cost.description }}</td>
                      <td>{{ cost.amount | money: claim.currency }}</td>
                      <td>{{ cost.document_reference }}</td>
                      <td>
                        @if (cost.journal_entry_id; as entry) {
                          <code>{{ entry }}</code>
                        }
                      </td>
                      <td>
                        @if (!cost.journal_entry_id) {
                          <button
                            nz-button
                            nzSize="small"
                            nzDanger
                            nz-popconfirm
                            [nzPopconfirmTitle]="
                              'corporate_insurance.action.confirm_delete' | translate
                            "
                            (nzOnConfirm)="removeCost(cost)"
                          >
                            {{ 'corporate_insurance.action.delete' | translate }}
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }

            <nz-divider
              nzOrientation="left"
              [nzText]="'corporate_insurance.label.documents' | translate"
            ></nz-divider>
            <div class="upload">
              <nz-select
                [attr.aria-label]="'corporate_insurance.label.attachment_kind' | translate"
                [ngModel]="kind()"
                (ngModelChange)="kind.set($event)"
              >
                @for (item of kinds; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="enumKey('attachment_kind', item) | translate"
                  ></nz-option>
                }
              </nz-select>
              <nz-upload
                [nzCustomRequest]="customRequest"
                [nzShowUploadList]="false"
                [nzDisabled]="store.busy()"
              >
                <button nz-button type="button">
                  {{ 'corporate_insurance.action.upload' | translate }}
                </button>
              </nz-upload>
              <small>{{ 'corporate_insurance.label.upload_hint' | translate }}</small>
            </div>
            @if (claim.attachments.length === 0) {
              <nz-empty
                [nzNotFoundContent]="'corporate_insurance.label.no_documents' | translate"
              ></nz-empty>
            } @else {
              <nz-table
                #files
                nzSize="small"
                nzTableLayout="auto"
                [nzData]="claim.attachments"
                [nzShowPagination]="false"
              >
                <thead>
                  <tr>
                    <th scope="col">{{ 'corporate_insurance.label.documents' | translate }}</th>
                    <th scope="col">
                      {{ 'corporate_insurance.label.attachment_kind' | translate }}
                    </th>
                    <th scope="col">{{ 'corporate_insurance.label.uploaded_at' | translate }}</th>
                    <th scope="col">{{ 'corporate_insurance.label.actions' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (file of files.data; track file.id) {
                    <tr>
                      <td>{{ file.name }}</td>
                      <td>{{ enumKey('attachment_kind', file.kind) | translate }}</td>
                      <td>{{ file.uploaded_at.slice(0, 10) }}</td>
                      <td>
                        <div class="row-actions">
                          <button nz-button nzSize="small" (click)="download(file)">
                            {{ 'corporate_insurance.action.download' | translate }}
                          </button>
                          <button
                            nz-button
                            nzSize="small"
                            nzDanger
                            nz-popconfirm
                            [nzPopconfirmTitle]="
                              'corporate_insurance.action.confirm_delete' | translate
                            "
                            (nzOnConfirm)="removeFile(file)"
                          >
                            {{ 'corporate_insurance.action.delete' | translate }}
                          </button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>

    <!-- Appraisal -->
    <nz-modal
      [nzVisible]="modal() === 'appraise'"
      [nzTitle]="'corporate_insurance.label.appraise_modal_title' | translate"
      [nzOkText]="'corporate_insurance.action.save' | translate"
      [nzCancelText]="'corporate_insurance.action.cancel' | translate"
      [nzOkDisabled]="!appraisalValid()"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="modal.set(null)"
      (nzOnOk)="submitAppraisal()"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="m-recognized">{{
            'corporate_insurance.label.appraisal_recognized_amount' | translate
          }}</label>
          <nz-input-number
            nzId="m-recognized"
            [nzMin]="0"
            [nzPrecision]="2"
            [ngModel]="appraisedAmount()"
            (ngModelChange)="appraisedAmount.set($event)"
          ></nz-input-number>
        </div>
        <div class="field">
          <label for="m-appraisal-date">{{
            'corporate_insurance.label.appraisal_date' | translate
          }}</label>
          <input
            id="m-appraisal-date"
            nz-input
            type="date"
            [max]="today"
            [ngModel]="appraisalDate()"
            (ngModelChange)="appraisalDate.set($event)"
          />
        </div>
        <div class="field">
          <label for="m-adjuster">{{
            'corporate_insurance.label.loss_adjuster' | translate
          }}</label>
          <input
            id="m-adjuster"
            nz-input
            [ngModel]="adjuster()"
            (ngModelChange)="adjuster.set($event)"
          />
        </div>
      </ng-container>
    </nz-modal>

    <!-- Approval -->
    <nz-modal
      [nzVisible]="modal() === 'approve'"
      [nzTitle]="'corporate_insurance.action.approve' | translate"
      [nzOkText]="'corporate_insurance.action.approve' | translate"
      [nzCancelText]="'corporate_insurance.action.cancel' | translate"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="modal.set(null)"
      (nzOnOk)="submitApproval()"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="m-approved">{{ 'corporate_insurance.label.approved_on' | translate }}</label>
          <input
            id="m-approved"
            nz-input
            type="date"
            [max]="today"
            [ngModel]="approvedOn()"
            (ngModelChange)="approvedOn.set($event)"
          />
        </div>
      </ng-container>
    </nz-modal>

    <!-- Rejection -->
    <nz-modal
      [nzVisible]="modal() === 'reject'"
      [nzTitle]="'corporate_insurance.action.reject' | translate"
      [nzOkText]="'corporate_insurance.action.reject' | translate"
      [nzCancelText]="'corporate_insurance.action.cancel' | translate"
      [nzOkDanger]="true"
      [nzOkDisabled]="reason().trim() === ''"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="modal.set(null)"
      (nzOnOk)="submitRejection()"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="m-reason">{{
            'corporate_insurance.label.rejection_reason' | translate
          }}</label>
          <textarea
            id="m-reason"
            nz-input
            rows="3"
            maxlength="255"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        </div>
      </ng-container>
    </nz-modal>

    <!-- Indemnity receipt -->
    <nz-modal
      [nzVisible]="modal() === 'settle'"
      [nzTitle]="'corporate_insurance.label.settle_modal_title' | translate"
      [nzOkText]="'corporate_insurance.action.settle_indemnity' | translate"
      [nzCancelText]="'corporate_insurance.action.cancel' | translate"
      [nzOkDisabled]="!settlement().valid"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="modal.set(null)"
      (nzOnOk)="submitSettlement()"
    >
      <ng-container *nzModalContent>
        <p>{{ 'corporate_insurance.label.settle_hint' | translate }}</p>
        <p>
          <strong>{{ 'corporate_insurance.label.indemnity_outstanding' | translate }}:</strong>
          {{ outstanding() | money: store.claim()?.currency }}
        </p>
        <div class="field">
          <label for="m-amount">{{
            'corporate_insurance.label.received_amount' | translate
          }}</label>
          <nz-input-number
            nzId="m-amount"
            [nzMin]="0"
            [nzMax]="outstanding()"
            [nzPrecision]="2"
            [ngModel]="receiptAmount()"
            (ngModelChange)="receiptAmount.set($event)"
          ></nz-input-number>
          @if (settlement().errors.amount === 'amount_exceeds') {
            <small class="err">{{
              'corporate_insurance.error.settlement_exceeds_expected'
                | translate: { outstanding: outstanding() }
            }}</small>
          } @else if (settlement().errors.amount) {
            <small class="err">{{
              'corporate_insurance.message.validation_error' | translate
            }}</small>
          }
        </div>
        <div class="field">
          <label for="m-received">{{
            'corporate_insurance.label.received_date' | translate
          }}</label>
          <input
            id="m-received"
            nz-input
            type="date"
            [max]="today"
            [ngModel]="receivedDate()"
            (ngModelChange)="receivedDate.set($event)"
          />
          @if (settlement().errors.received_date) {
            <small class="err">{{
              'corporate_insurance.message.validation_error' | translate
            }}</small>
          }
        </div>
        <div class="field">
          <label for="m-bank">{{ 'corporate_insurance.label.bank_account' | translate }}</label>
          <input
            id="m-bank"
            nz-input
            [ngModel]="bankAccount()"
            (ngModelChange)="bankAccount.set($event)"
          />
        </div>
        <div class="field">
          <label for="m-document">{{
            'corporate_insurance.label.document_reference' | translate
          }}</label>
          <input
            id="m-document"
            nz-input
            maxlength="80"
            [ngModel]="documentReference()"
            (ngModelChange)="documentReference.set($event)"
          />
        </div>
      </ng-container>
    </nz-modal>

    <!-- Cost -->
    <nz-modal
      [nzVisible]="modal() === 'cost'"
      [nzTitle]="'corporate_insurance.action.add_cost' | translate"
      [nzOkText]="'corporate_insurance.action.save' | translate"
      [nzCancelText]="'corporate_insurance.action.cancel' | translate"
      [nzOkDisabled]="!costValid()"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="modal.set(null)"
      (nzOnOk)="submitCost()"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="m-cost-type">{{ 'corporate_insurance.label.cost_type' | translate }}</label>
          <nz-select
            nzId="m-cost-type"
            [ngModel]="costType()"
            (ngModelChange)="costType.set($event)"
          >
            @for (type of costTypes; track type) {
              <nz-option
                [nzValue]="type"
                [nzLabel]="enumKey('claim_cost_type', type) | translate"
              ></nz-option>
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="m-cost-description">{{
            'corporate_insurance.label.description' | translate
          }}</label>
          <input
            id="m-cost-description"
            nz-input
            maxlength="255"
            [ngModel]="costDescription()"
            (ngModelChange)="costDescription.set($event)"
          />
        </div>
        <div class="field">
          <label for="m-cost-date">{{ 'corporate_insurance.label.cost_date' | translate }}</label>
          <input
            id="m-cost-date"
            nz-input
            type="date"
            [ngModel]="costDate()"
            (ngModelChange)="costDate.set($event)"
          />
        </div>
        <div class="field">
          <label for="m-cost-amount">{{
            'corporate_insurance.label.cost_amount' | translate
          }}</label>
          <nz-input-number
            nzId="m-cost-amount"
            [nzMin]="0"
            [nzPrecision]="2"
            [ngModel]="costAmount()"
            (ngModelChange)="costAmount.set($event)"
          ></nz-input-number>
        </div>
        <div class="field">
          <label for="m-cost-reference">{{
            'corporate_insurance.label.document_reference' | translate
          }}</label>
          <input
            id="m-cost-reference"
            nz-input
            maxlength="80"
            [ngModel]="costReference()"
            (ngModelChange)="costReference.set($event)"
          />
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 16px 0;
    }
    .gap {
      display: block;
      margin-top: 16px;
    }
    .section {
      margin: 16px 0 8px;
    }
    .upload {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .upload nz-select {
      min-width: 200px;
    }
    .row-actions {
      display: flex;
      gap: 4px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .field nz-input-number {
      width: 100%;
    }
    .err {
      color: #cf1322;
    }
  `,
})
export class ClaimDossierComponent {
  protected readonly store = inject(ClaimDossierStore);
  private readonly feedback = inject(CiFeedback);

  /** The dossier to show; null hides the drawer. */
  readonly claimId = input<string | null>(null);
  readonly closed = output<void>();
  /** A write changed the dossier: the list behind should reload. */
  readonly changed = output<void>();

  protected readonly enumKey = enumKey;
  protected readonly statusColor = claimStatusColor;
  protected readonly kinds = CI_ATTACHMENT_KINDS;
  protected readonly costTypes = CI_MANUAL_COST_TYPES;
  protected readonly today = todayParam();

  protected readonly modal = signal<DossierModal | null>(null);
  protected readonly kind = signal<CiAttachmentKind>('photo');

  protected readonly appraisedAmount = signal<number | null>(null);
  protected readonly appraisalDate = signal(todayParam());
  protected readonly adjuster = signal('');
  protected readonly approvedOn = signal(todayParam());
  protected readonly reason = signal('');
  protected readonly receiptAmount = signal<number | null>(null);
  protected readonly receivedDate = signal(todayParam());
  protected readonly bankAccount = signal('');
  protected readonly documentReference = signal('');
  protected readonly costType = signal<CiClaimCostPayload['cost_type']>('REPAIR_INTERNAL');
  protected readonly costDescription = signal('');
  protected readonly costDate = signal(todayParam());
  protected readonly costAmount = signal<number | null>(null);
  protected readonly costReference = signal('');

  protected readonly timeline = computed(() =>
    claimTimelineIndex(this.store.claim()?.status ?? 'OPEN'),
  );
  protected readonly actions = computed(() => {
    const claim = this.store.claim();
    return claimActions({
      status: claim?.status ?? 'CLOSED',
      indemnity_outstanding: claim?.indemnity_outstanding ?? 0,
    });
  });
  protected readonly outstanding = computed(() => this.store.claim()?.indemnity_outstanding ?? 0);
  protected readonly settlement = computed(() =>
    checkSettlement({
      amount: this.receiptAmount(),
      receivedDate: this.receivedDate(),
      outstanding: this.outstanding(),
    }),
  );
  protected readonly appraisalValid = computed(() => (this.appraisedAmount() ?? -1) >= 0);
  protected readonly costValid = computed(
    () =>
      this.costDescription().trim() !== '' &&
      this.costDate() !== '' &&
      (this.costAmount() ?? 0) > 0,
  );

  constructor() {
    effect(() => {
      const id = this.claimId();
      untracked(() => {
        if (id === null) {
          this.store.close();
          this.modal.set(null);
        } else {
          void this.store.open(id);
        }
      });
    });
  }

  /** The upload goes through the store (FormData with `file` and `kind`), so the dossier reloads with the new document. */
  protected readonly customRequest = (item: NzUploadXHRArgs): Subscription =>
    from(this.store.upload(item.postFile as File, this.kind())).subscribe((outcome) => {
      if (outcome.ok) {
        item.onSuccess?.(null, item.file, null);
        this.feedback.success('corporate_insurance.message.attachment_saved');
        this.changed.emit();
      } else {
        item.onError?.(new Error(outcome.errorKey ?? ''), item.file);
        this.feedback.failure(outcome);
      }
    });

  protected openModal(modal: DossierModal): void {
    this.reason.set('');
    this.approvedOn.set(todayParam());
    this.modal.set(modal);
  }

  protected openAppraise(): void {
    const claim = this.store.claim();
    this.appraisedAmount.set(
      claim?.appraisal_recognized_amount ?? claim?.initial_damage_estimate ?? null,
    );
    this.appraisalDate.set(todayParam());
    this.adjuster.set(claim?.loss_adjuster_name ?? '');
    this.modal.set('appraise');
  }

  protected openSettle(): void {
    this.receiptAmount.set(this.outstanding());
    this.receivedDate.set(todayParam());
    this.bankAccount.set('');
    this.documentReference.set('');
    this.modal.set('settle');
  }

  protected openCost(): void {
    this.costType.set('REPAIR_INTERNAL');
    this.costDescription.set('');
    this.costDate.set(todayParam());
    this.costAmount.set(null);
    this.costReference.set('');
    this.modal.set('cost');
  }

  /** Closes the modal and reports on a write; a refusal keeps the modal open. */
  private async finish(action: Promise<CiOutcome>, message: string): Promise<void> {
    const outcome = await action;
    if (outcome.ok) {
      this.modal.set(null);
      this.feedback.success(message);
      this.changed.emit();
    } else {
      this.feedback.failure(outcome);
    }
  }

  protected submitAppraisal(): Promise<void> {
    const amount = this.appraisedAmount();
    if (amount === null || amount < 0) {
      return Promise.resolve();
    }
    return this.finish(
      this.store.appraise({
        recognized_amount: amount,
        appraisal_date: this.appraisalDate() || null,
        loss_adjuster_name: this.adjuster().trim() === '' ? null : this.adjuster().trim(),
      }),
      'corporate_insurance.message.claim_appraised',
    );
  }

  protected submitApproval(): Promise<void> {
    return this.finish(
      this.store.approve(this.approvedOn() || null),
      'corporate_insurance.message.claim_approved',
    );
  }

  protected submitRejection(): Promise<void> {
    return this.finish(
      this.store.reject(this.reason().trim()),
      'corporate_insurance.message.claim_rejected',
    );
  }

  protected submitSettlement(): Promise<void> {
    const amount = this.receiptAmount();
    if (amount === null || !this.settlement().valid) {
      return Promise.resolve();
    }
    return this.finish(
      this.store.settle({
        amount,
        received_date: this.receivedDate() || null,
        bank_account_id: this.bankAccount().trim() === '' ? null : this.bankAccount().trim(),
        document_reference:
          this.documentReference().trim() === '' ? null : this.documentReference().trim(),
      }),
      'corporate_insurance.message.indemnity_settled',
    );
  }

  protected submitCost(): Promise<void> {
    const amount = this.costAmount();
    if (amount === null || !this.costValid()) {
      return Promise.resolve();
    }
    return this.finish(
      this.store.addCost({
        cost_type: this.costType(),
        description: this.costDescription().trim(),
        cost_date: this.costDate(),
        amount,
        document_reference: this.costReference().trim() === '' ? null : this.costReference().trim(),
      }),
      'corporate_insurance.message.cost_saved',
    );
  }

  protected async removeCost(cost: CiClaimCost): Promise<void> {
    await this.finish(this.store.removeCost(cost.id), 'corporate_insurance.message.cost_deleted');
  }

  protected async removeFile(file: CiClaimAttachment): Promise<void> {
    await this.finish(
      this.store.removeAttachment(file.id),
      'corporate_insurance.message.attachment_deleted',
    );
  }

  protected async download(file: CiClaimAttachment): Promise<void> {
    const outcome = await this.store.download(file.id, file.name);
    if (!outcome.ok) {
      this.feedback.failure(outcome);
    }
  }
}
