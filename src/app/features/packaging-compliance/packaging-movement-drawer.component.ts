import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { PkgContainer, PkgDocumentType, PkgMovementPayload } from '@core';
import { TranslatePipe } from '@shared';
import { PkgPartnerSelectComponent } from './packaging-pickers.component';
import {
  blankMovementForm,
  enumKey,
  isMovementValid,
  movementPayloadOf,
  PkgMovementForm,
  PkgProblem,
} from './packaging.util';

/** Initial values of a movement: a document panel presets the partner, the document and the container. */
export type PkgMovementPreset = Partial<PkgMovementForm>;

/**
 * Drawer to record a movement of returnable containers (delivery, return, adjustment or carrier transfer, which is a delivery to a carrier).
 * It only builds the payload: the host screen sends it through its own store and reports the outcome back through `saving` and `problem`.
 */
@Component({
  selector: 'app-pkg-movement-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    PkgPartnerSelectComponent,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="480"
      [nzTitle]="'PKG.UI.movement_title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (problem(); as failure) {
          <nz-alert
            class="feedback"
            data-test="movement-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.detail ?? ('PKG.UI.save_error' | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <div class="field wide">
            <label for="pkg-mv-partner">{{ 'PKG.UI.f_partner' | translate }}</label>
            <app-pkg-partner-select
              inputId="pkg-mv-partner"
              testId="movement-partner"
              [disabled]="lockPartner()"
              [knownName]="partnerName()"
              [value]="form().partner_id"
              (valueChange)="patch({ partner_id: $event })"
            />
          </div>
          <div class="field">
            <label for="pkg-mv-role">{{ 'PKG.UI.f_partner_role' | translate }}</label>
            <nz-select
              nzId="pkg-mv-role"
              data-test="movement-role"
              [ngModel]="form().partner_role"
              (ngModelChange)="patch({ partner_role: $event ?? null })"
            >
              @for (role of roles(); track role) {
                <nz-option [nzValue]="role" [nzLabel]="roleKey(role) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="pkg-mv-type">{{ 'PKG.UI.f_movement_type' | translate }}</label>
            <nz-select
              nzId="pkg-mv-type"
              data-test="movement-type"
              [ngModel]="form().movement_type"
              (ngModelChange)="patch({ movement_type: $event ?? null })"
            >
              @for (type of movementTypes(); track type) {
                <nz-option [nzValue]="type" [nzLabel]="movementKey(type) | translate"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field wide">
            <label for="pkg-mv-container">{{ 'PKG.UI.f_container' | translate }}</label>
            <nz-select
              nzId="pkg-mv-container"
              data-test="movement-container"
              [ngModel]="form().container_type_id"
              (ngModelChange)="patch({ container_type_id: $event ?? null })"
            >
              @for (container of containers(); track container.id) {
                <nz-option
                  [nzValue]="container.id"
                  [nzLabel]="container.code + ' - ' + container.name"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="pkg-mv-qty">{{ 'PKG.UI.f_quantity' | translate }}</label>
            <nz-input-number
              nzId="pkg-mv-qty"
              data-test="movement-quantity"
              [nzStep]="1"
              [ngModel]="form().quantity"
              (ngModelChange)="patch({ quantity: $event })"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="pkg-mv-date">{{ 'PKG.UI.f_document_date' | translate }}</label>
            <nz-date-picker
              nzId="pkg-mv-date"
              [ngModel]="form().document_date"
              (ngModelChange)="patch({ document_date: $event })"
            ></nz-date-picker>
          </div>
          <div class="field wide">
            <label for="pkg-mv-notes">{{ 'PKG.UI.f_notes' | translate }}</label>
            <textarea
              nz-input
              id="pkg-mv-notes"
              rows="2"
              [ngModel]="form().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </div>
        </div>
        <div class="drawer-actions">
          <button nz-button type="button" data-test="movement-cancel" (click)="closed.emit()">
            {{ 'PKG.UI.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="movement-save"
            [nzLoading]="saving()"
            [disabled]="!valid()"
            (click)="submit()"
          >
            {{ 'PKG.UI.record_movement' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styleUrl: './packaging.scss',
})
export class PkgMovementDrawerComponent {
  readonly visible = input.required<boolean>();
  readonly preset = input<PkgMovementPreset>({});
  readonly containers = input<readonly PkgContainer[]>([]);
  readonly roles = input<readonly string[]>([]);
  readonly movementTypes = input<readonly string[]>([]);
  /** Document the movement belongs to (a delivery note or an invoice); none for a manual movement. */
  readonly document = input<{ type: PkgDocumentType; id: string } | null>(null);
  readonly lockPartner = input<boolean>(false);
  readonly partnerName = input<string | null>(null);
  readonly saving = input<boolean>(false);
  readonly problem = input<PkgProblem | null>(null);

  readonly submitted = output<PkgMovementPayload>();
  readonly closed = output<void>();

  protected readonly form = signal<PkgMovementForm>(blankMovementForm());
  protected readonly valid = computed(() => isMovementValid(this.form()));
  protected readonly roleKey = (value: string): string => enumKey('ROLE', value);
  protected readonly movementKey = (value: string): string => enumKey('MOVEMENT', value);

  constructor() {
    // A fresh form every time the drawer opens, with the values the host presets.
    effect(() => {
      if (this.visible()) {
        const preset = this.preset();
        untracked(() => this.form.set(blankMovementForm(preset)));
      }
    });
  }

  protected patch(changes: Partial<PkgMovementForm>): void {
    this.form.update((current) => ({ ...current, ...changes }));
  }

  protected submit(): void {
    if (this.valid()) {
      this.submitted.emit(movementPayloadOf(this.form(), this.document()));
    }
  }
}
