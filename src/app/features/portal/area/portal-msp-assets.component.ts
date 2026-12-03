import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { firstValueFrom } from 'rxjs';
import { MspAsset, MspPortalApiService } from '@core';
import { TranslatePipe } from '@shared';
import { MspTagComponent } from '../../msp/components/msp-tag.component';
import { errorKey, failureOf, warrantyColor, warrantyIcon } from '../../msp/msp.util';

/** `/portal/msp-assets`: the IT assets the provider manages for the customer, with the state of the warranty and the maintenance. */
@Component({
  selector: 'app-portal-msp-assets',
  imports: [DatePipe, MspTagComponent, NzAlertModule, NzSpinModule, NzTableModule, TranslatePipe],
  template: `
    <h2>{{ 'MSP.PORTAL.assetsTitle' | translate }}</h2>
    @if (error(); as key) {
      <nz-alert nzType="error" nzShowIcon data-test="portal-error" [nzMessage]="key | translate" />
    }
    <nz-spin [nzSpinning]="loading()">
      <nz-table #table nzSize="small" [nzData]="assets()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MSP.PORTAL.asset' | translate }}</th>
            <th>{{ 'MSP.PORTAL.type' | translate }}</th>
            <th>{{ 'MSP.PORTAL.location' | translate }}</th>
            <th>{{ 'MSP.PORTAL.warranty' | translate }}</th>
            <th>{{ 'MSP.PORTAL.maintenance' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (asset of table.data; track asset.id) {
            <tr data-test="portal-asset">
              <td>
                {{ asset.name }}
                <div class="hint">{{ asset.asset_tag }}</div>
              </td>
              <td>{{ 'MSP.V.asset_type.' + asset.asset_type | translate }}</td>
              <td>{{ asset.location ?? '–' }}</td>
              <td>
                <app-msp-tag
                  enumName="warranty_state"
                  [value]="asset.warranty_state"
                  [color]="warrantyColor(asset.warranty_state)"
                  [icon]="warrantyIcon(asset.warranty_state)"
                ></app-msp-tag>
                @if (asset.warranty_expires_on) {
                  <div class="hint">{{ asset.warranty_expires_on | date: 'mediumDate' }}</div>
                }
              </td>
              <td>
                <app-msp-tag
                  enumName="warranty_state"
                  [value]="asset.maintenance_state"
                  [color]="warrantyColor(asset.maintenance_state)"
                  [icon]="warrantyIcon(asset.maintenance_state)"
                ></app-msp-tag>
                @if (asset.maintenance_expires_on) {
                  <div class="hint">{{ asset.maintenance_expires_on | date: 'mediumDate' }}</div>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="5" data-test="portal-empty">
                  {{ 'MSP.PORTAL.assetsEmpty' | translate }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>
    </nz-spin>
  `,
  styles: '.hint{color:#666;font-size:12px}',
})
export class PortalMspAssetsComponent implements OnInit {
  private readonly api = inject(MspPortalApiService);

  protected readonly assets = signal<MspAsset[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly warrantyColor = warrantyColor;
  protected readonly warrantyIcon = warrantyIcon;

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      this.assets.set((await firstValueFrom(this.api.listAssets())).data);
    } catch (failure) {
      this.error.set(errorKey(failureOf(failure).code));
    }
    this.loading.set(false);
  }
}
