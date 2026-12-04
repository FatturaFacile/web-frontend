import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DmsApiService, DmsStorageUsage } from '@core';
import { TranslatePipe } from '@shared';
import { formatBytes, usagePercent, usageStatus } from './dms-dossier.util';

/**
 * Vault usage of the company against its quota: the deduplicated bytes on disk, what deduplication saves and a warning
 * as the quota fills up.
 */
@Component({
  selector: 'app-storage-quota-widget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzProgressModule, NzTagModule, TranslatePipe],
  template: `
    @if (usage(); as u) {
      <div class="quota" data-test="storage-quota">
        <div class="quota-head">
          <strong>{{ 'dmsDossier.storage.title' | translate }}</strong>
          @if (u.is_full) {
            <nz-tag nzColor="error">{{ 'dmsDossier.storage.full' | translate }}</nz-tag>
          } @else if (u.is_near_limit) {
            <nz-tag nzColor="warning">{{ 'dmsDossier.storage.nearLimit' | translate }}</nz-tag>
          }
        </div>
        @if (u.quota_bytes !== null) {
          <nz-progress [nzPercent]="percent()" [nzStatus]="status()" nzSize="small" />
          <div class="quota-numbers">
            {{ 'dmsDossier.storage.used' | translate: { used: bytes(u.physical_bytes), quota: bytes(u.quota_bytes) } }}
          </div>
        } @else {
          <div class="quota-numbers">
            {{ 'dmsDossier.storage.usedUnlimited' | translate: { used: bytes(u.physical_bytes) } }}
          </div>
        }
        @if (u.saved_bytes > 0) {
          <div class="quota-saved" data-test="storage-saved">
            {{ 'dmsDossier.storage.saved' | translate: { saved: bytes(u.saved_bytes) } }}
          </div>
        }
      </div>
    }
  `,
  styles: `
    .quota { min-width: 240px; }
    .quota-head { display: flex; gap: 8px; align-items: center; }
    .quota-numbers, .quota-saved { color: var(--ant-color-text-secondary, #8c8c8c); font-size: 12px; }
  `,
})
export class StorageQuotaWidgetComponent implements OnInit {
  private readonly api = inject(DmsApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly usage = signal<DmsStorageUsage | null>(null);
  protected readonly percent = computed(() => usagePercent(this.usage()));
  protected readonly status = computed(() => usageStatus(this.usage()));

  ngOnInit(): void {
    this.refresh();
  }

  /** Reads the usage again, for example after an upload. */
  refresh(): void {
    this.api
      .getStorageUsage()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.usage.set(response.data), error: () => this.usage.set(null) });
  }

  protected bytes(value: number): string {
    return formatBytes(value);
  }
}
