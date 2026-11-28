import { Component, input } from '@angular/core';
import { ApSlot, AP_VISITOR_SIZES } from '@core';
import { TranslatePipe } from '@shared';
import { capacityLevel, wristbandHex } from './adventure-parks.util';

/**
 * Live capacity matrix of a day: one row per slot, one column per harness size (BABY, JUNIOR, ADULT, XL) with the harnesses
 * still free over the harnesses in stock. The colour follows how much is left; the wristband colour of the slot and the visitors
 * already on the course are shown next to the time.
 */
@Component({
  selector: 'app-ap-slot-matrix',
  imports: [TranslatePipe],
  template: `
    <table class="matrix" data-test="slot-matrix">
      <caption class="sr-only">
        {{
          'adventureParks.matrix.caption' | translate
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">{{ 'adventureParks.matrix.slot' | translate }}</th>
          <th scope="col">{{ 'adventureParks.matrix.wristband' | translate }}</th>
          @for (size of sizes; track size) {
            <th scope="col" class="num">{{ 'adventureParks.size.' + size | translate }}</th>
          }
          <th scope="col" class="num">{{ 'adventureParks.matrix.activeVisitors' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (slot of slots(); track slot.id) {
          <tr [attr.data-test]="'slot-' + slot.id" [class.closed]="!slot.is_open">
            <th scope="row">
              {{ slot.start_time }} - {{ slot.end_time }}
              @if (!slot.is_open) {
                <span class="muted">{{ 'adventureParks.matrix.closed' | translate }}</span>
              }
            </th>
            <td>
              <span class="band" [style.background]="hex(slot.wristband_color)"></span>
              {{ 'adventureParks.wristband.' + slot.wristband_color | translate }}
            </td>
            @for (size of sizes; track size) {
              <td
                class="num cell"
                [class]="'num cell ' + level(slot, size)"
                [attr.data-test]="'cell-' + slot.id + '-' + size"
                [attr.data-level]="level(slot, size)"
              >
                <strong>{{ slot.stock[size].remaining }}</strong> / {{ slot.stock[size].total }}
                @if (level(slot, size) === 'soldout') {
                  <span class="muted">{{ 'adventureParks.matrix.soldOut' | translate }}</span>
                }
              </td>
            }
            <td class="num">{{ slot.active_visitors }}</td>
          </tr>
        } @empty {
          <tr>
            <td [attr.colspan]="sizes.length + 3" class="empty">
              {{ 'adventureParks.matrix.empty' | translate }}
            </td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    .matrix {
      width: 100%;
      border-collapse: collapse;
    }
    .matrix th,
    .matrix td {
      padding: 8px 12px;
      border-bottom: 1px solid var(--ant-border-color-split, #f0f0f0);
      text-align: left;
    }
    .num {
      text-align: right;
      white-space: nowrap;
    }
    .cell.ok {
      background: rgb(82 196 26 / 15%);
    }
    .cell.low {
      background: rgb(250 173 20 / 20%);
    }
    .cell.critical {
      background: rgb(250 140 22 / 30%);
    }
    .cell.soldout {
      background: rgb(255 77 79 / 25%);
    }
    .cell.none {
      color: var(--ant-text-color-secondary, #595959);
    }
    .closed {
      opacity: 0.6;
    }
    .band {
      display: inline-block;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 1px solid rgb(0 0 0 / 25%);
      vertical-align: middle;
      margin-right: 6px;
    }
    .muted {
      margin-left: 6px;
      font-size: 12px;
      font-weight: normal;
      color: var(--ant-text-color-secondary, #595959);
    }
    .empty {
      text-align: center;
      color: var(--ant-text-color-secondary, #595959);
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class SlotMatrixComponent {
  readonly slots = input.required<readonly ApSlot[]>();
  protected readonly sizes = AP_VISITOR_SIZES;

  protected level(slot: ApSlot, size: (typeof AP_VISITOR_SIZES)[number]): string {
    return capacityLevel(slot.stock[size]);
  }

  protected hex(color: string): string {
    return wristbandHex(color);
  }
}
