import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { SfpItemsKind, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { DriverFieldComponent } from './driver-field.component';
import { FinancialPlanningStore } from './financial-planning.store';
import { driverGroups, FEATURED_DRIVERS } from './financial-planning.util';
import { RevenueMixEditorComponent } from './revenue-mix-editor.component';

/**
 * CFO driver control panel: slider and number pairs of the selected scenario. Every change starts a debounced live simulation (a newer one
 * cancels the pending request); Save stores the drivers and the statements of the scenario.
 */
@Component({
  selector: 'app-sfp-driver-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    DriverFieldComponent,
    RevenueMixEditorComponent,
    NzButtonModule,
    NzCardModule,
    NzCollapseModule,
    NzSkeletonModule,
    NzSwitchModule,
  ],
  template: `
    <nz-card [nzTitle]="'sfp.drivers.title' | translate" [nzExtra]="extra" data-testid="sfp-driver-panel">
      <ng-template #extra>
        <span class="toggle">
          <nz-switch
            nzSize="small"
            [ngModel]="store.withSensitivity()"
            (ngModelChange)="store.setWithSensitivity($event)"
            [attr.aria-label]="'sfp.drivers.with_sensitivity' | translate"
            data-testid="sfp-sensitivity-toggle"
          ></nz-switch>
          <span>{{ 'sfp.drivers.with_sensitivity' | translate }}</span>
        </span>
      </ng-template>

      @if (meta(); as meta) {
        <div class="featured" [attr.aria-busy]="store.simulating()">
          @for (key of featured(); track key) {
            <app-sfp-driver-field
              [driverKey]="key"
              [definition]="meta.drivers[key]"
              [value]="store.draft()[key] ?? 0"
              [disabled]="readonly()"
              (valueChange)="store.setDriver(key, $event)"
            />
          }
        </div>

        <nz-collapse nzGhost>
          @for (group of groups(); track group.group) {
            <nz-collapse-panel [nzHeader]="'sfp.driver_group.' + group.group | translate">
              @for (key of group.keys; track key) {
                <app-sfp-driver-field
                  [driverKey]="key"
                  [definition]="meta.drivers[key]"
                  [value]="store.draft()[key] ?? 0"
                  [disabled]="readonly()"
                  (valueChange)="store.setDriver(key, $event)"
                />
              }
            </nz-collapse-panel>
          }
        </nz-collapse>

        <app-sfp-revenue-mix-editor [readonly]="readonly()" />

        <div class="actions">
          <button nz-button type="button" data-testid="sfp-reset" [disabled]="!store.dirty()" (click)="store.resetDraft()">
            {{ 'sfp.action.reset' | translate }}
          </button>
          <button nz-button type="button" (click)="openItems.emit('headcount')">{{ 'sfp.action.drawer_headcount' | translate }}</button>
          <button nz-button type="button" (click)="openItems.emit('capex')">{{ 'sfp.action.drawer_capex' | translate }}</button>
          <button nz-button type="button" (click)="openItems.emit('debts')">{{ 'sfp.action.drawer_debt' | translate }}</button>
          <button nz-button type="button" (click)="openItems.emit('covenants')">{{ 'sfp.action.drawer_covenants' | translate }}</button>
          @if (!readonly()) {
            <button nz-button nzType="primary" type="button" data-testid="sfp-save" [nzLoading]="store.saving()" (click)="save()">
              {{ 'sfp.action.save_scenario' | translate }}
            </button>
          }
          @if (store.simulating()) {
            <span class="busy" role="status" data-testid="sfp-simulating">{{ 'sfp.msg.loading' | translate }}</span>
          }
        </div>
      } @else {
        <nz-skeleton [nzActive]="true" [nzParagraph]="{ rows: 8 }" />
      }
    </nz-card>
  `,
  styles: `
    .toggle {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .featured {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 4px 32px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-top: 16px;
    }
    .busy {
      opacity: 0.7;
    }
  `,
})
export class DriverPanelComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly readonly = input(false);
  readonly openItems = output<SfpItemsKind>();

  protected readonly meta = this.store.meta;
  protected readonly featured = computed(() => {
    const drivers = this.store.meta()?.drivers ?? {};

    return FEATURED_DRIVERS.filter((key) => key in drivers);
  });
  protected readonly groups = computed(() => driverGroups(this.store.meta()?.drivers ?? {}));

  protected async save(): Promise<void> {
    if (await this.store.saveScenario()) {
      this.message.success(this.translate.instant('sfp.msg.results_saved'));
    }
  }
}
