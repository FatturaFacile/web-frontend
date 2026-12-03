import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TranslatePipe } from '@shared';
import { TeTile, TILE_GAP, TILE_SIZE } from './tax-engine.util';

/**
 * Tile-grid map of Europe (EU-27 and Switzerland): each country is a square placed where it lies, coloured by the revenue of the period. Plain SVG bound to
 * signals, so it needs no map data, no external CDN and works offline. Click or Enter on a tile selects the country; the title of a tile is its native
 * tooltip.
 */
@Component({
  selector: 'app-europe-tile-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  styleUrl: './tax-engine.scss',
  template: `
    <svg
      class="te-map"
      data-test="map"
      role="group"
      [attr.viewBox]="'0 0 ' + width() + ' ' + height()"
      [attr.aria-label]="'TAXENG.MAP.title' | translate"
    >
      @for (tile of tiles(); track tile.iso) {
        <g
          class="te-map__tile"
          role="button"
          tabindex="0"
          [attr.data-iso]="tile.iso"
          [attr.aria-pressed]="tile.iso === selected()"
          [class.te-map__tile--selected]="tile.iso === selected()"
          (click)="countrySelect.emit(tile.iso)"
          (keydown.enter)="countrySelect.emit(tile.iso)"
        >
          <title>{{ tooltip(tile) }}</title>
          <rect
            [attr.x]="tile.x"
            [attr.y]="tile.y"
            [attr.width]="size"
            [attr.height]="size"
            rx="6"
            [attr.class]="'te-map__rect te-map__rect--l' + tile.level"
          />
          <text [attr.x]="tile.x + size / 2" [attr.y]="tile.y + size / 2 + 5" text-anchor="middle" class="te-map__label">
            {{ tile.iso }}
          </text>
        </g>
      }
    </svg>
    <div class="te-map__legend" aria-hidden="true">
      <span>{{ 'TAXENG.MAP.low' | translate }}</span>
      @for (level of levels; track level) {
        <i [class]="'te-map__swatch te-map__rect--l' + level"></i>
      }
      <span>{{ 'TAXENG.MAP.high' | translate }}</span>
    </div>
  `,
})
export class EuropeTileMapComponent {
  readonly tiles = input.required<TeTile[]>();
  readonly selected = input<string | null>(null);
  readonly countrySelect = output<string>();

  protected readonly size = TILE_SIZE;
  protected readonly levels = [0, 1, 2, 3, 4, 5];
  protected readonly width = computed(() => Math.max(0, ...this.tiles().map((tile) => tile.x)) + TILE_SIZE + TILE_GAP);
  protected readonly height = computed(() => Math.max(0, ...this.tiles().map((tile) => tile.y)) + TILE_SIZE + TILE_GAP);

  protected tooltip(tile: TeTile): string {
    return tile.sales
      ? `${tile.iso}: ${tile.sales.revenue_eur} EUR (${tile.sales.transaction_count})`
      : tile.iso;
  }
}
