import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { EamApiService } from './eam-api.service';
import { EamEnumPipe } from './eam-catalog.service';
import { EamDowntimeTimerComponent } from './eam-downtime-timer.component';
import {
  EamAssetSelectComponent,
  EamFailureCodeSelectComponent,
  EamLookupSelectComponent,
} from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import {
  EAM_PRIORITIES,
  EamAsset,
  EamBreakdownPayload,
  EamPriority,
  EamWorkOrder,
} from './eam.models';
import { assetStatusColor, normalizeQrInput, openBreakdownOf, problemOf } from './eam.util';

/** "Segnala Guasto Bordo Linea": scan / type the QR tag (or pick the asset) and report the breakdown; the machine stopped time starts the downtime clock. */
@Component({
  selector: 'app-eam-breakdown-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamAssetSelectComponent,
    EamDowntimeTimerComponent,
    EamEnumPipe,
    EamFailureCodeSelectComponent,
    EamLookupSelectComponent,
    EamTPipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTagModule,
    ReactiveFormsModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="680px"
      [nzVisible]="visible()"
      [nzTitle]="'EAM.UI.breakdown_title' | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        @if (reportedOrder(); as order) {
          <div class="breakdown-result" data-test="breakdown-result">
            <nz-alert
              nzType="success"
              nzShowIcon
              [nzMessage]="'EAM.UI.breakdown_reported' | eamT: { number: order.work_order_number }"
              [nzDescription]="
                order.asset ? order.asset.asset_code + ' — ' + order.asset.name : null
              "
            ></nz-alert>
            <p class="downtime-label">{{ 'EAM.UI.downtime_running' | eamT }}</p>
            <p class="downtime-big">
              <app-eam-downtime-timer
                [stoppedAt]="order.machine_stopped_at"
                [restartedAt]="order.machine_restarted_at"
                [finalMinutes]="order.actual_downtime_minutes"
              />
            </p>
            <p class="hint">{{ 'EAM.UI.downtime_hint' | eamT }}</p>
          </div>
        } @else {
          @if (error(); as text) {
            <nz-alert
              class="feedback"
              data-test="breakdown-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="text"
            ></nz-alert>
          }
          @if (existingOrderId(); as existingId) {
            <p>
              <button
                nz-button
                type="button"
                data-test="breakdown-open-existing"
                (click)="openExisting(existingId)"
              >
                {{ 'EAM.UI.open_existing_breakdown' | eamT }}
              </button>
            </p>
          }
          <form class="form-grid" [formGroup]="form" data-test="breakdown-form">
            <label class="field wide">
              <span>{{ 'EAM.UI.qr_scan_label' | eamT }}</span>
              <div class="inline-actions">
                <input
                  nz-input
                  formControlName="qr"
                  data-test="breakdown-qr"
                  [placeholder]="'EAM.UI.qr_scan_placeholder' | eamT"
                  (keydown.enter)="resolveQr($event)"
                />
                <button
                  nz-button
                  type="button"
                  data-test="breakdown-resolve"
                  [nzLoading]="resolving()"
                  (click)="resolveQr()"
                >
                  {{ 'EAM.UI.qr_resolve' | eamT }}
                </button>
              </div>
            </label>
            @if (resolved(); as asset) {
              <div class="field wide" data-test="breakdown-asset-resolved">
                <nz-tag [nzColor]="statusColor(asset)">{{
                  asset.status | eamEnum: 'assetStatus'
                }}</nz-tag>
                <strong>{{ asset.asset_code }} — {{ asset.name }}</strong>
              </div>
            }
            <div class="field wide">
              <span>{{ 'EAM.UI.or_select_asset' | eamT }}</span>
              <app-eam-asset-select
                #assetSelect
                testId="breakdown-asset"
                [value]="form.controls.asset_id.value"
                (picked)="onAssetPicked($event)"
              />
            </div>
            <label class="field wide">
              <span>{{ 'EAM.UI.failure_description' | eamT }}</span>
              <textarea
                nz-input
                rows="3"
                formControlName="failure_description"
                data-test="breakdown-description"
              ></textarea>
            </label>
            <label class="field">
              <span>{{ 'EAM.UI.col_priority' | eamT }}</span>
              <nz-select formControlName="priority" data-test="breakdown-priority">
                @for (value of priorities; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'priority'"></nz-option>
                }
              </nz-select>
            </label>
            <div class="field">
              <span>{{ 'EAM.UI.assigned_technician' | eamT }}</span>
              <app-eam-lookup-select
                source="users"
                testId="breakdown-technician"
                [value]="form.controls.assigned_technician_id.value"
                (valueChange)="form.controls.assigned_technician_id.setValue($event)"
              />
            </div>
            <div class="field">
              <span>{{ 'EAM.UI.external_vendor' | eamT }}</span>
              <app-eam-lookup-select
                source="suppliers"
                testId="breakdown-vendor"
                [value]="form.controls.external_vendor_id.value"
                (valueChange)="form.controls.external_vendor_id.setValue($event)"
              />
            </div>
            <div class="field wide">
              <span>{{ 'EAM.UI.failure_code_optional' | eamT }}</span>
              <app-eam-failure-code-select
                testId="breakdown-failure-code"
                [value]="form.controls.failure_code_iso14224.value"
                (valueChange)="form.controls.failure_code_iso14224.setValue($event)"
              />
            </div>
          </form>
        }
      </ng-container>
    </nz-modal>

    <ng-template #footerTpl>
      @if (reportedOrder(); as order) {
        <button nz-button type="button" data-test="breakdown-close" (click)="close()">
          {{ 'EAM.UI.close' | eamT }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="breakdown-open-wo"
          (click)="openWorkOrder(order)"
        >
          {{ 'EAM.UI.open_work_order' | eamT }}
        </button>
      } @else {
        <button nz-button type="button" (click)="close()">{{ 'EAM.UI.cancel' | eamT }}</button>
        <button
          nz-button
          nzType="primary"
          nzDanger
          type="button"
          data-test="breakdown-submit"
          [disabled]="!canSubmit()"
          [nzLoading]="busy()"
          (click)="submit()"
        >
          {{ 'EAM.UI.breakdown_submit' | eamT }}
        </button>
      }
    </ng-template>
  `,
})
export class EamBreakdownModalComponent {
  private readonly api = inject(EamApiService);
  private readonly router = inject(Router);
  private readonly eam = inject(EamTranslationService);
  private readonly assetSelect = viewChild<EamAssetSelectComponent>('assetSelect');

  readonly visible = model(false);
  /** Asset preselected (the asset detail panel). */
  readonly assetId = input<string | null>(null);
  readonly reported = output<EamWorkOrder>();

  protected readonly priorities = EAM_PRIORITIES;
  protected readonly busy = signal(false);
  protected readonly resolving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly resolved = signal<EamAsset | null>(null);
  protected readonly reportedOrder = signal<EamWorkOrder | null>(null);
  /** The work order that is already open for the asset (the refusal `breakdown_already_open`). */
  protected readonly existingOrderId = signal<string | null>(null);
  /** Bumped by the form so the submit button follows the typed text. */
  private readonly revision = signal(0);

  protected readonly form = new FormGroup({
    qr: new FormControl<string>('', { nonNullable: true }),
    asset_id: new FormControl<string | null>(null),
    failure_description: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    failure_code_iso14224: new FormControl<string | null>(null),
    priority: new FormControl<EamPriority>('CriticalLineStop', { nonNullable: true }),
    assigned_technician_id: new FormControl<string | null>(null),
    external_vendor_id: new FormControl<string | null>(null),
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.revision.update((value) => value + 1));

    effect(() => {
      if (this.visible()) {
        untracked(() => this.reset(this.assetId()));
      }
    });
  }

  protected statusColor(asset: EamAsset): string {
    return assetStatusColor(asset.status);
  }

  /** The report needs an asset (picked, resolved from the QR or at least a QR text for the API to resolve) and a description. */
  protected canSubmit(): boolean {
    this.revision();
    const value = this.form.getRawValue();
    const hasTarget =
      this.resolved() !== null || value.asset_id !== null || normalizeQrInput(value.qr) !== null;
    return hasTarget && value.failure_description.trim() !== '';
  }

  protected onAssetPicked(asset: EamAsset | null): void {
    this.form.controls.asset_id.setValue(asset?.id ?? null);
    this.resolved.set(asset);
    if (asset?.asset_tag_qr) {
      this.form.controls.qr.setValue(asset.asset_tag_qr);
    }
  }

  /** Resolves the typed / pasted / scanned tag with `assets/by-qr/{tag}`. */
  protected async resolveQr(event?: Event): Promise<void> {
    event?.preventDefault();
    const tag = normalizeQrInput(this.form.controls.qr.value);
    if (tag === null) {
      return;
    }

    this.resolving.set(true);
    this.error.set(null);
    try {
      const asset = (await firstValueFrom(this.api.getAssetByQr(tag))).data;
      this.form.controls.asset_id.setValue(asset.id);
      this.form.controls.qr.setValue(tag);
      this.resolved.set(asset);
      this.assetSelect()?.include(asset);
    } catch (error) {
      this.resolved.set(null);
      this.error.set(problemOf(error).detail);
    } finally {
      this.resolving.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const qr = normalizeQrInput(value.qr);
    const payload: EamBreakdownPayload = {
      failure_description: value.failure_description.trim(),
      priority: value.priority,
      ...(value.asset_id !== null
        ? { asset_id: value.asset_id }
        : qr !== null
          ? { asset_tag_qr: qr }
          : {}),
      ...(value.failure_code_iso14224 !== null
        ? { failure_code_iso14224: value.failure_code_iso14224 }
        : {}),
      ...(value.assigned_technician_id !== null
        ? { assigned_technician_id: value.assigned_technician_id }
        : {}),
      ...(value.external_vendor_id !== null
        ? { external_vendor_id: value.external_vendor_id }
        : {}),
    };

    this.busy.set(true);
    this.error.set(null);
    try {
      const order = (await firstValueFrom(this.api.reportBreakdown(payload))).data;
      this.reportedOrder.set(order);
      this.reported.emit(order);
    } catch (error) {
      const problem = problemOf(error);
      // A second breakdown on a machine that is already stopped is refused: the open work order is offered instead.
      this.existingOrderId.set(openBreakdownOf(problem));
      this.error.set(problem.detail ?? this.eam.t('EAM.UI.save_error'));
    } finally {
      this.busy.set(false);
    }
  }

  protected close(): void {
    this.visible.set(false);
  }

  protected openExisting(id: string): void {
    this.visible.set(false);
    void this.router.navigate(['/eam/work-orders'], { queryParams: { open: id } });
  }

  protected openWorkOrder(order: EamWorkOrder): void {
    this.visible.set(false);
    void this.router.navigate(['/eam/work-orders'], { queryParams: { open: order.id } });
  }

  private reset(assetId: string | null): void {
    this.error.set(null);
    this.existingOrderId.set(null);
    this.resolved.set(null);
    this.reportedOrder.set(null);
    this.form.reset({
      qr: '',
      asset_id: assetId,
      failure_description: '',
      failure_code_iso14224: null,
      priority: 'CriticalLineStop',
      assigned_technician_id: null,
      external_vendor_id: null,
    });
  }
}
