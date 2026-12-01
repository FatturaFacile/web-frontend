import {
  Component,
  computed,
  inject,
  input,
  model,
  output,
  Pipe,
  PipeTransform,
} from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WsDecodedScan, WsResolution } from '@core';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslatePipe } from '@shared';
import { keypadPress, SIGNAL_ICON, WsBanner, WsNotice } from './ws.util';

/** The label of a value of the API (`WMSSCAN.V.<group>_<value>`); a value without a label shows as it is. */
@Pipe({ name: 'wsLabel', pure: false })
export class WsLabelPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: string | null | undefined, group: string): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const key = `WMSSCAN.V.${group}_${value}`;
    const text = this.i18n.translate(key);
    return text === key ? value : text;
  }
}

/** The text of an error or warning code of the API (`WMSSCAN.ERR.<code>`); a code without a text shows as it is. */
@Pipe({ name: 'wsError', pure: false })
export class WsErrorPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(code: string | null | undefined): string {
    if (code === null || code === undefined || code === '') {
      return '';
    }
    const key = `WMSSCAN.ERR.${code}`;
    const text = this.i18n.translate(key);
    return text === key ? code : text;
  }
}

/** The outcome of an action of a screen: the text of the API when it sent one, else the dictionary text of the key. */
@Component({
  selector: 'app-ws-notice',
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (notice(); as current) {
      <nz-alert
        class="ws-notice"
        nzShowIcon
        nzCloseable
        [nzType]="current.type"
        [nzMessage]="current.key | translate: current.params ?? {}"
        [nzDescription]="current.text ?? null"
        (nzOnClose)="closed.emit()"
        role="status"
      ></nz-alert>
    }
  `,
  styles: ['.ws-notice{margin-bottom:16px;display:block}'],
})
export class WsNoticeComponent {
  readonly notice = input<WsNotice | null>(null);
  readonly closed = output<void>();
}

/** The status banner: green, amber or red with an icon and the word of the signal, and the text the API sent. */
@Component({
  selector: 'app-ws-banner',
  imports: [TranslatePipe, WsLabelPipe],
  styleUrl: './ws.scss',
  template: `
    <div
      [class]="'ws-banner ws-banner--' + tone()"
      [attr.role]="tone() === 'error' ? 'alert' : 'status'"
      aria-atomic="true"
    >
      <i class="icon" [class]="icon()" aria-hidden="true"></i>
      <div>
        <span class="label">{{ tone() | wsLabel: 'signal' }}</span>
        @if (banner(); as current) {
          @if (current.text; as text) {
            <span>{{ text }}</span>
          } @else if (current.key; as key) {
            <span>{{ key | translate: current.params }}</span>
          }
          @if (current.next; as next) {
            <span class="next">
              {{ 'WMSSCAN.UI.term.nextExpected' | translate: { step: next | wsLabel: 'next' } }}
            </span>
          }
        } @else {
          <span>{{ 'WMSSCAN.UI.term.ready' | translate }}</span>
        }
      </div>
    </div>
  `,
})
export class WsBannerComponent {
  readonly banner = input<WsBanner | null>(null);

  protected readonly tone = computed(() => this.banner()?.signal ?? 'idle');
  protected readonly icon = computed(() => {
    const signal = this.banner()?.signal;
    return signal === undefined ? 'fa-solid fa-barcode' : SIGNAL_ICON[signal];
  });
}

/** A value of the API as a tag with an icon and the word of its label (`WMSSCAN.V.<group>_<value>`). */
@Component({
  selector: 'app-ws-tag',
  imports: [NzTagModule, WsLabelPipe],
  template: `
    <nz-tag class="ws-tag" [nzColor]="color()">
      @if (icon(); as iconClass) {
        <i [class]="iconClass" aria-hidden="true"></i>
      }
      <span>{{ value() | wsLabel: group() }}</span>
    </nz-tag>
  `,
  styles: ['.ws-tag{display:inline-flex;align-items:center;gap:6px}'],
})
export class WsTagComponent {
  readonly value = input<string>('');
  readonly group = input<string>('status');
  readonly color = input<string>('default');
  readonly icon = input<string | null>(null);
}

/** Large touch keypad for a quantity; `value` is the text typed so far. */
@Component({
  selector: 'app-ws-keypad',
  imports: [NzButtonModule, TranslatePipe],
  styleUrl: './ws.scss',
  template: `
    <div class="ws-keypad" role="group" [attr.aria-label]="'WMSSCAN.UI.common.keypad' | translate">
      <output class="display" [attr.aria-label]="'WMSSCAN.UI.common.quantity' | translate">{{
        value() || '0'
      }}</output>
      @for (key of keys; track key) {
        <button nz-button type="button" (click)="press(key)">{{ key }}</button>
      }
      <button
        nz-button
        type="button"
        (click)="press('back')"
        [attr.aria-label]="'WMSSCAN.UI.common.backspace' | translate"
      >
        <i class="fa-solid fa-delete-left" aria-hidden="true"></i>
      </button>
      <button nz-button type="button" nzDanger (click)="press('clear')">
        {{ 'WMSSCAN.UI.common.clear' | translate }}
      </button>
      <button
        nz-button
        type="button"
        nzType="primary"
        style="grid-column: span 2"
        (click)="confirmed.emit()"
      >
        {{ 'WMSSCAN.UI.common.ok' | translate }}
      </button>
    </div>
  `,
})
export class WsKeypadComponent {
  readonly value = model<string>('');
  readonly confirmed = output<void>();

  protected readonly keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0'];

  protected press(key: string): void {
    this.value.update((current) => keypadPress(current, key));
  }
}

/** The GS1 application identifiers of a decoded scan: code, label, raw and parsed value, and whether it is valid. */
@Component({
  selector: 'app-ws-elements',
  imports: [NzTableModule, TranslatePipe, WsTagComponent],
  styleUrl: './ws.scss',
  template: `
    @if (decoded(); as scan) {
      <dl class="ws-facts" style="margin-bottom: 12px">
        <div>
          <dt>{{ 'WMSSCAN.UI.res.symbology' | translate }}</dt>
          <dd>{{ scan.symbology }}</dd>
        </div>
        <div>
          <dt>{{ 'WMSSCAN.UI.res.kind' | translate }}</dt>
          <dd>{{ scan.kind }}</dd>
        </div>
        <div>
          <dt>{{ 'WMSSCAN.UI.res.normalized' | translate }}</dt>
          <dd class="mono">{{ scan.normalized }}</dd>
        </div>
        <div>
          <dt>{{ 'WMSSCAN.UI.res.valid' | translate }}</dt>
          <dd>
            <app-ws-tag
              [value]="scan.valid ? 'yes' : 'no'"
              group="valid"
              [color]="scan.valid ? 'green' : 'red'"
              [icon]="scan.valid ? 'fa-solid fa-check' : 'fa-solid fa-xmark'"
            ></app-ws-tag>
          </dd>
        </div>
      </dl>

      @if (scan.errors.length > 0 || scan.warnings.length > 0) {
        <div class="ws-actions" style="margin: 0 0 12px">
          @for (code of scan.errors; track code) {
            <span class="ws-tag"
              ><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i> {{ code }}</span
            >
          }
          @for (code of scan.warnings; track code) {
            <span class="ws-tag"
              ><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> {{ code }}</span
            >
          }
        </div>
      }

      @if (scan.elements.length > 0) {
        <nz-table #elementsTable [nzData]="scan.elements" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'WMSSCAN.UI.res.ai' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.aiLabel' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.rawValue' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.parsedValue' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.valid' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (element of elementsTable.data; track $index) {
              <tr>
                <td class="mono">{{ element.ai }}</td>
                <td>{{ element.label }}</td>
                <td class="mono">{{ element.raw }}</td>
                <td class="mono">
                  {{ element.value }}
                  @if (element.unit) {
                    <span class="hint"> {{ element.unit }}</span>
                  }
                </td>
                <td>
                  <app-ws-tag
                    [value]="element.valid ? 'yes' : 'no'"
                    group="valid"
                    [color]="element.valid ? 'green' : 'red'"
                    [icon]="element.valid ? 'fa-solid fa-check' : 'fa-solid fa-xmark'"
                  ></app-ws-tag>
                  @if (element.error) {
                    <span class="hint"> {{ element.error }}</span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      } @else if (scan.epc) {
        <pre class="ws-json mono">{{ epcText() }}</pre>
      } @else {
        <p class="hint">{{ 'WMSSCAN.UI.res.noElements' | translate }}</p>
      }
    }
  `,
})
export class WsElementsComponent {
  readonly decoded = input<WsDecodedScan | null>(null);

  protected readonly epcText = computed(() => JSON.stringify(this.decoded()?.epc ?? {}, null, 2));
}

/** The records a scan resolved to: item, lot (existing or to be created), serial, bin, load unit, expiry status and stock. */
@Component({
  selector: 'app-ws-resolution',
  imports: [NzTableModule, TranslatePipe, WsLabelPipe, WsTagComponent],
  styleUrl: './ws.scss',
  template: `
    @if (resolution(); as found) {
      <div class="ws-panel">
        <div class="ws-actions" style="margin-top: 0">
          <app-ws-tag
            [value]="found.entity_type"
            group="entity"
            [color]="found.resolved ? 'blue' : 'orange'"
            icon="fa-solid fa-crosshairs"
          ></app-ws-tag>
          @for (matched of found.matched_by; track matched) {
            <app-ws-tag [value]="matched" group="match" icon="fa-solid fa-link"></app-ws-tag>
          }
          <app-ws-tag
            [value]="found.expiry.status"
            group="expiry"
            [color]="expiryColor()"
            [icon]="expiryIcon()"
          ></app-ws-tag>
        </div>

        <dl class="ws-facts" style="margin-top: 12px">
          @if (found.item; as item) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.sku' | translate }}</dt>
              <dd class="mono">{{ item.sku }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.res.name' | translate }}</dt>
              <dd>{{ item.name }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.res.tracking' | translate }}</dt>
              <dd>{{ item.tracking_type | wsLabel: 'tracking' }}</dd>
            </div>
            @if (item.uom) {
              <div>
                <dt>{{ 'WMSSCAN.UI.res.uom' | translate }}</dt>
                <dd>{{ item.uom }}</dd>
              </div>
            }
            @if (item.gtin) {
              <div>
                <dt>{{ 'WMSSCAN.UI.res.gtin' | translate }}</dt>
                <dd class="mono">{{ item.gtin }}</dd>
              </div>
            }
          }
          @if (found.lot; as lot) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.lot' | translate }}</dt>
              <dd class="mono">{{ lot.lot_number }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.res.lotState' | translate }}</dt>
              <dd>
                <app-ws-tag
                  [value]="lotState()"
                  group="lot"
                  [color]="lot.exists ? 'green' : lot.auto_create_eligible ? 'blue' : 'orange'"
                  [icon]="lot.exists ? 'fa-solid fa-check' : 'fa-solid fa-plus'"
                ></app-ws-tag>
                @if (lot.is_quarantined) {
                  <app-ws-tag
                    value="quarantined"
                    group="lot"
                    color="red"
                    icon="fa-solid fa-ban"
                  ></app-ws-tag>
                }
              </dd>
            </div>
          }
          @if (found.expiry.date) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.expiry' | translate }}</dt>
              <dd>
                {{ found.expiry.date }}
                @if (found.expiry.days_left !== null) {
                  <span class="hint">
                    ({{ 'WMSSCAN.UI.res.daysLeft' | translate: { days: found.expiry.days_left } }})
                  </span>
                }
              </dd>
            </div>
          }
          @if (found.serial; as serial) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.serial' | translate }}</dt>
              <dd class="mono">{{ serial.serial_number }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.res.serialStatus' | translate }}</dt>
              <dd>{{ serial.status }}</dd>
            </div>
          }
          @if (found.bin; as bin) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.bin' | translate }}</dt>
              <dd class="mono">{{ bin.code }}</dd>
            </div>
            @if (bin.zone_type) {
              <div>
                <dt>{{ 'WMSSCAN.UI.res.zone' | translate }}</dt>
                <dd>{{ bin.zone_type }}</dd>
              </div>
            }
            @if (bin.is_locked) {
              <div>
                <dt>{{ 'WMSSCAN.UI.res.binState' | translate }}</dt>
                <dd>
                  <app-ws-tag
                    value="locked"
                    group="bin"
                    color="red"
                    icon="fa-solid fa-lock"
                  ></app-ws-tag>
                </dd>
              </div>
            }
          }
          @if (found.load_unit; as unit) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.lpn' | translate }}</dt>
              <dd class="mono">{{ unit.lpn }}</dd>
            </div>
            @if (unit.sscc) {
              <div>
                <dt>{{ 'WMSSCAN.UI.res.sscc' | translate }}</dt>
                <dd class="mono">{{ unit.sscc }}</dd>
              </div>
            }
            <div>
              <dt>{{ 'WMSSCAN.UI.res.unitStatus' | translate }}</dt>
              <dd>{{ unit.status }}</dd>
            </div>
            @if (unit.container_type) {
              <div>
                <dt>{{ 'WMSSCAN.UI.res.container' | translate }}</dt>
                <dd>{{ unit.container_type | wsLabel: 'container' }}</dd>
              </div>
            }
          }
          @if (found.scanned_quantity) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.scannedQuantity' | translate }}</dt>
              <dd>{{ found.scanned_quantity }}</dd>
            </div>
          }
          @for (weight of weights(); track weight.key) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.weight_' + weight.key | translate }}</dt>
              <dd>{{ weight.value }}</dd>
            </div>
          }
        </dl>

        @if (found.stock; as stock) {
          <h4 style="margin: 16px 0 8px">{{ 'WMSSCAN.UI.res.stock' | translate }}</h4>
          <dl class="ws-facts">
            <div>
              <dt>{{ 'WMSSCAN.UI.res.onHand' | translate }}</dt>
              <dd>{{ stock.on_hand }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.res.reserved' | translate }}</dt>
              <dd>{{ stock.reserved }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.res.available' | translate }}</dt>
              <dd>{{ stock.available }}</dd>
            </div>
          </dl>
          @if (stock.bins.length > 0) {
            <nz-table
              #binsTable
              [nzData]="stock.bins"
              nzSize="small"
              [nzShowPagination]="false"
              style="margin-top: 8px"
            >
              <thead>
                <tr>
                  <th>{{ 'WMSSCAN.UI.res.bin' | translate }}</th>
                  <th>{{ 'WMSSCAN.UI.res.onHand' | translate }}</th>
                  <th>{{ 'WMSSCAN.UI.res.available' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of binsTable.data; track $index) {
                  <tr>
                    <td class="mono">{{ row.barcode ?? row.bin_id }}</td>
                    <td>{{ row.on_hand }}</td>
                    <td>{{ row.available }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        }
      </div>
    }
  `,
})
export class WsResolutionComponent {
  readonly resolution = input<WsResolution | null>(null);

  protected readonly lotState = computed(() => {
    const lot = this.resolution()?.lot;
    if (lot === null || lot === undefined) {
      return 'none';
    }
    return lot.exists ? 'existing' : lot.auto_create_eligible ? 'creatable' : 'new';
  });

  protected readonly expiryColor = computed(() => {
    switch (this.resolution()?.expiry.status) {
      case 'expired':
        return 'red';
      case 'near_expiry':
        return 'orange';
      case 'valid':
        return 'green';
      default:
        return 'default';
    }
  });

  protected readonly expiryIcon = computed(() => {
    switch (this.resolution()?.expiry.status) {
      case 'expired':
        return 'fa-solid fa-circle-xmark';
      case 'near_expiry':
        return 'fa-solid fa-triangle-exclamation';
      case 'valid':
        return 'fa-solid fa-circle-check';
      default:
        return 'fa-regular fa-calendar';
    }
  });

  protected readonly weights = computed(() =>
    Object.entries(this.resolution()?.weights ?? {}).map(([key, value]) => ({ key, value })),
  );
}
