import { Component, computed, input, output, signal } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { IpCoverageCountry, IpCoverageState } from '@core';
import { TranslatePipe } from '@shared';
import { COVERAGE_FILL } from './intellectual-property.util';

interface MapTile {
  code: string;
  x: number;
  y: number;
  /** Regional offices (EPO, EUIPO, WIPO) are drawn with a dashed border. */
  region: boolean;
}

/** Simplified tile map: a rough geographic layout, no external map library. */
export const MAP_TILES: readonly MapTile[] = [
  { code: 'EP', x: 190, y: 14, region: true },
  { code: 'EM', x: 276, y: 14, region: true },
  { code: 'WO', x: 362, y: 14, region: true },
  { code: 'US', x: 20, y: 84, region: false },
  { code: 'GB', x: 190, y: 84, region: false },
  { code: 'DE', x: 276, y: 84, region: false },
  { code: 'FR', x: 190, y: 144, region: false },
  { code: 'CH', x: 276, y: 144, region: false },
  { code: 'IT', x: 362, y: 144, region: false },
  { code: 'CN', x: 470, y: 84, region: false },
  { code: 'JP', x: 556, y: 84, region: false },
];

const LEGEND: readonly IpCoverageState[] = ['GRANTED', 'PENDING', 'EXPIRING', 'NONE'];

/**
 * Interactive coverage map: every tile is coloured by the status of the filings of that country or office (granted, pending,
 * expiring, none). Hovering or focusing a tile shows its filing numbers and expiry; a click selects it so the filings table filters.
 */
@Component({
  selector: 'app-ip-coverage-map',
  imports: [NzTagModule, TranslatePipe],
  template: `
    <svg
      class="map"
      viewBox="0 0 650 210"
      role="group"
      [attr.aria-label]="'intellectualProperty.map.title' | translate"
    >
      @for (tile of tiles(); track tile.code) {
        <g
          class="tile"
          role="button"
          tabindex="0"
          [attr.aria-pressed]="selected() === tile.code"
          [attr.aria-label]="
            ('intellectualProperty.region.' + tile.code | translate) +
            ': ' +
            ('intellectualProperty.coverage.' + tile.state | translate)
          "
          (mouseenter)="hovered.set(tile.code)"
          (mouseleave)="hovered.set(null)"
          (focus)="hovered.set(tile.code)"
          (blur)="hovered.set(null)"
          (click)="countrySelected.emit(tile.code)"
          (keydown.enter)="countrySelected.emit(tile.code)"
          (keydown.space)="$event.preventDefault(); countrySelected.emit(tile.code)"
        >
          <title>
            {{ 'intellectualProperty.region.' + tile.code | translate }}:
            {{ 'intellectualProperty.coverage.' + tile.state | translate }}
          </title>
          <rect
            [attr.x]="tile.x"
            [attr.y]="tile.y"
            width="76"
            height="50"
            rx="8"
            [attr.fill]="tile.fill"
            [attr.stroke]="
              selected() === tile.code ? '#262626' : tile.region ? '#595959' : tile.fill
            "
            [attr.stroke-width]="selected() === tile.code ? 3 : 1.5"
            [attr.stroke-dasharray]="tile.region ? '5 3' : null"
          />
          <text
            [attr.x]="tile.x + 38"
            [attr.y]="tile.y + 31"
            text-anchor="middle"
            font-size="16"
            font-weight="600"
            [attr.fill]="tile.state === 'NONE' ? '#262626' : '#ffffff'"
          >
            {{ tile.code }}
          </text>
        </g>
      }
    </svg>

    <ul class="legend">
      @for (state of legend; track state) {
        <li>
          <span class="swatch" [style.background]="fill[state]"></span>
          {{ 'intellectualProperty.coverage.' + state | translate }}
        </li>
      }
    </ul>

    @if (detail(); as entry) {
      <div class="detail" role="status">
        <strong>{{ entry.country_code }}</strong>
        <nz-tag [nzColor]="fill[entry.status]">
          {{ 'intellectualProperty.coverage.' + entry.status | translate }}
        </nz-tag>
        @for (filing of entry.filings; track filing.id) {
          <div>
            {{ filing.application_number }}
            <span class="muted">
              {{ 'intellectualProperty.office.' + filing.office | translate }}
              @if (filing.expiration_date) {
                ·
                {{ 'intellectualProperty.field.expirationDate' | translate }}:
                {{ filing.expiration_date }}
              }
            </span>
          </div>
        }
      </div>
    }
  `,
  styles: `
    .map {
      width: 100%;
      max-height: 280px;
    }

    .tile {
      cursor: pointer;
      outline: none;
    }

    .tile:focus-visible rect {
      stroke: #262626;
      stroke-width: 3;
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin: 8px 0;
      padding: 0;
      list-style: none;
      font-size: 12px;
    }

    .swatch {
      display: inline-block;
      width: 12px;
      height: 12px;
      margin-right: 6px;
      border-radius: 3px;
      vertical-align: middle;
    }

    .detail {
      padding: 8px 12px;
      border: 1px solid var(--ant-border-color-base, #d9d9d9);
      border-radius: 6px;
      font-size: 13px;
    }

    .muted {
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class CoverageMapComponent {
  readonly countries = input.required<IpCoverageCountry[]>();
  readonly selected = input<string | null>(null);
  readonly countrySelected = output<string>();

  readonly hovered = signal<string | null>(null);
  readonly legend = LEGEND;
  readonly fill = COVERAGE_FILL;

  readonly tiles = computed(() =>
    MAP_TILES.map((tile) => {
      const state: IpCoverageState =
        this.countries().find((entry) => entry.country_code === tile.code)?.status ?? 'NONE';
      return { ...tile, state, fill: COVERAGE_FILL[state] };
    }),
  );

  /** The country the pointer is on, otherwise the selected one. */
  readonly detail = computed(() => {
    const code = this.hovered() ?? this.selected();
    return this.countries().find((entry) => entry.country_code === code) ?? null;
  });
}
