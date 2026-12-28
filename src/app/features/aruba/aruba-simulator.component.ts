import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ARUBA_SIMULATED_NOTIFICATIONS,
  ArubaApiService,
  ArubaSimulatedNotification,
  ArubaTransmission,
  I18nService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { reportHttpError } from '../hr/shared/hr-http.util';

/**
 * SDI simulator of the Aruba demo environment: makes Aruba receive an invoice for the account and answer a transmitted invoice with RC, NS, MC, NE, DT or
 * AT, so the whole cycle (callbacks, status, timeline, buyer outcome) can be tested. It is refused by the API in production, and the page says so.
 */
@Component({
  selector: 'app-aruba-simulator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styles: [
    `
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: var(--space-3);
      }
      .field label {
        display: block;
        font-weight: 600;
        margin-bottom: var(--space-1);
      }
      .hint {
        display: block;
        color: var(--text-secondary);
        margin-top: var(--space-1);
      }
      nz-card {
        margin-bottom: var(--space-3);
      }
    `,
  ],
  template: `
    <app-page-header
      [title]="'ARUBA.SIMULATOR.title' | translate"
      [subtitle]="'ARUBA.SIMULATOR.subtitle' | translate"
    />

    @if (loaded() && !available()) {
      <nz-alert
        nzType="warning"
        nzShowIcon
        [nzMessage]="'ARUBA.SIMULATOR.demoOnly' | translate"
        data-test="aruba-simulator-unavailable"
      />
    }

    @if (available()) {
      <nz-card [nzTitle]="'ARUBA.SIMULATOR.receivedTitle' | translate">
        <p>{{ 'ARUBA.SIMULATOR.receivedIntro' | translate }}</p>
        <div class="grid">
          <div class="field">
            <label for="sim-country">{{ 'ARUBA.SIMULATOR.country' | translate }}</label>
            <input
              id="sim-country"
              nz-input
              maxlength="2"
              [ngModel]="country()"
              (ngModelChange)="country.set($event)"
            />
          </div>
          <div class="field">
            <label for="sim-vat">{{ 'ARUBA.SIMULATOR.vat' | translate }}</label>
            <input id="sim-vat" nz-input [ngModel]="vat()" (ngModelChange)="vat.set($event)" />
            <span class="hint">{{ 'ARUBA.SIMULATOR.vatHint' | translate }}</span>
          </div>
          <div class="field">
            <label for="sim-fiscal">{{ 'ARUBA.SIMULATOR.fiscalCode' | translate }}</label>
            <input
              id="sim-fiscal"
              nz-input
              [ngModel]="fiscal()"
              (ngModelChange)="fiscal.set($event)"
            />
          </div>
        </div>
        <p style="margin-top: var(--space-3)">
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="simulatingInvoice()"
            (click)="simulateInvoice()"
            data-test="aruba-simulate-invoice"
          >
            {{ 'ARUBA.SIMULATOR.receivedAction' | translate }}
          </button>
        </p>
        @if (lastInvoiceFile()) {
          <nz-alert
            nzType="success"
            nzShowIcon
            [nzMessage]="
              'ARUBA.SIMULATOR.receivedDone' | translate: { file: lastInvoiceFile() ?? '' }
            "
            data-test="aruba-simulated-file"
          />
        }
      </nz-card>

      <nz-card [nzTitle]="'ARUBA.SIMULATOR.notificationTitle' | translate">
        <p>{{ 'ARUBA.SIMULATOR.notificationIntro' | translate }}</p>
        <div class="grid">
          <div class="field">
            <label for="sim-invoice">{{ 'ARUBA.SIMULATOR.invoice' | translate }}</label>
            <nz-select
              id="sim-invoice"
              style="width: 100%"
              nzShowSearch
              [ngModel]="transmissionId()"
              (ngModelChange)="transmissionId.set($event)"
              [nzPlaceHolder]="'ARUBA.SIMULATOR.chooseInvoice' | translate"
            >
              @for (row of invoices(); track row.id) {
                <nz-option
                  [nzValue]="row.id"
                  [nzLabel]="
                    row.invoice_number ? row.invoice_number + ' · ' + row.filename : row.filename
                  "
                />
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="sim-type">{{ 'ARUBA.SIMULATOR.notification' | translate }}</label>
            <nz-select
              id="sim-type"
              style="width: 100%"
              [ngModel]="type()"
              (ngModelChange)="type.set($event)"
            >
              @for (value of types(); track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'ARUBA.SIMULATOR.TYPE.' + value | translate"
                />
              }
            </nz-select>
          </div>
        </div>
        <p style="margin-top: var(--space-3)">
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="!transmissionId()"
            [nzLoading]="simulatingNotification()"
            (click)="simulateNotification()"
            data-test="aruba-simulate-notification"
          >
            {{ 'ARUBA.SIMULATOR.notificationAction' | translate }}
          </button>
        </p>
      </nz-card>
    }
  `,
})
export class ArubaSimulatorComponent implements OnInit {
  private readonly api = inject(ArubaApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  /** The server owns the list; the known one is shown until it answers. */
  protected readonly types = signal<readonly ArubaSimulatedNotification[]>(
    ARUBA_SIMULATED_NOTIFICATIONS,
  );
  protected readonly loaded = signal(false);
  protected readonly available = signal(false);
  protected readonly invoices = signal<ArubaTransmission[]>([]);

  protected readonly country = signal('IT');
  protected readonly vat = signal('');
  protected readonly fiscal = signal('');
  protected readonly lastInvoiceFile = signal<string | null>(null);
  protected readonly simulatingInvoice = signal(false);

  protected readonly transmissionId = signal<string | null>(null);
  protected readonly type = signal<ArubaSimulatedNotification>('RC');
  protected readonly simulatingNotification = signal(false);

  ngOnInit(): void {
    this.api.getConfiguration().subscribe({
      next: (response) => {
        this.loaded.set(true);
        this.available.set(Boolean(response.data.id) && response.data.simulator_available === true);

        if (this.available()) {
          this.loadInvoices();
          this.loadTypes();
        }
      },
      error: (error: unknown) => {
        this.loaded.set(true);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  protected simulateInvoice(): void {
    this.simulatingInvoice.set(true);
    this.api
      .simulateReceivedInvoice({
        country_receiver: this.country().trim() || undefined,
        vatcode_receiver: this.vat().trim() || undefined,
        fiscalcode_receiver: this.fiscal().trim() || undefined,
      })
      .subscribe({
        next: (response) => {
          this.simulatingInvoice.set(false);
          this.lastInvoiceFile.set(String(response.data['invoiceFileName'] ?? ''));
          this.message.success(this.i18n.translate('ARUBA.MSG.simulatedInvoice'));
        },
        error: (error: unknown) => {
          this.simulatingInvoice.set(false);
          reportHttpError(error, this.message, this.i18n);
        },
      });
  }

  protected simulateNotification(): void {
    const id = this.transmissionId();
    if (!id) {
      return;
    }

    this.simulatingNotification.set(true);
    this.api.simulateNotification(id, this.type()).subscribe({
      next: () => {
        this.simulatingNotification.set(false);
        this.message.success(this.i18n.translate('ARUBA.MSG.simulatedNotification'));
      },
      error: (error: unknown) => {
        this.simulatingNotification.set(false);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  private loadTypes(): void {
    this.api.simulatorTypes().subscribe({
      next: (response) => this.types.set(response.data.notification_types),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  private loadInvoices(): void {
    this.api.listInvoices('out', { per_page: 100 }).subscribe({
      next: (response) => this.invoices.set(response.data),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }
}
