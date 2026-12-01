import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { I18nService, JobCostSankey } from '@core';
import { TranslatePipe } from '@shared';
import {
  EMPTY_SANKEY_LAYOUT,
  layoutSankey,
  relatedLinkIds,
  SankeyLayout,
  SankeyLinkLayout,
  SankeyNodeLayout,
} from './job-cost-sankey.util';

/**
 * Native SVG Sankey of one allocation run: cost pools (and the indirect labour) on the left, allocation keys in the middle, job orders on the right.
 * Hovering or focusing a node or a flow lights up the flows that feed and leave it and shows its amount. The layout is the pure `layoutSankey` function.
 */
@Component({
  selector: 'app-job-cost-sankey',
  imports: [DecimalPipe, TranslatePipe],
  styleUrl: './job-cost-allocation.scss',
  template: `
    @let diagram = layout();
    @if (diagram.nodes.length === 0) {
      <p class="hint" data-test="sankey-empty">{{ 'JOBCOST.UI.sankey_empty' | translate }}</p>
    } @else {
      <svg
        class="sankey"
        role="img"
        data-test="sankey"
        preserveAspectRatio="xMidYMid meet"
        [attr.viewBox]="'0 0 ' + diagram.width + ' ' + diagram.height"
        [attr.aria-label]="'JOBCOST.UI.sankey_title' | translate"
      >
        <title>{{ 'JOBCOST.UI.sankey_title' | translate }}</title>
        <desc>{{ 'JOBCOST.UI.sankey_description' | translate }}</desc>
        <g aria-hidden="false">
          @for (link of diagram.links; track link.id) {
            <path
              class="sankey-link"
              tabindex="0"
              data-test="sankey-link"
              [class]="linkClass(link)"
              [attr.d]="link.path"
              [attr.stroke-width]="link.thickness"
              [attr.aria-label]="linkText(link)"
              (mouseenter)="focus.set(link.id)"
              (mouseleave)="focus.set(null)"
              (focus)="focus.set(link.id)"
              (blur)="focus.set(null)"
            >
              <title>{{ linkText(link) }}</title>
            </path>
          }
        </g>
        <g>
          @for (node of diagram.nodes; track node.id) {
            <rect
              tabindex="0"
              data-test="sankey-node"
              [class]="nodeClass(node)"
              [attr.x]="node.x"
              [attr.y]="node.y"
              [attr.width]="node.width"
              [attr.height]="node.height"
              [attr.aria-label]="nodeText(node)"
              (mouseenter)="focus.set(node.id)"
              (mouseleave)="focus.set(null)"
              (focus)="focus.set(node.id)"
              (blur)="focus.set(null)"
            >
              <title>{{ nodeText(node) }}</title>
            </rect>
            <text
              class="sankey-label"
              aria-hidden="true"
              [attr.x]="labelX(node)"
              [attr.y]="labelY(node)"
              [attr.text-anchor]="labelAnchor(node)"
            >
              {{ node.label }}
            </text>
          }
        </g>
      </svg>
      <p class="sankey-readout" data-test="sankey-readout" aria-live="polite">
        @if (readout(); as text) {
          {{ text.label }}: {{ text.value | number: '1.2-2' }}
        }
      </p>
      @if (!diagram.conserved) {
        <p class="error-text" data-test="sankey-unbalanced">
          {{ 'JOBCOST.UI.sankey_unbalanced' | translate }}
        </p>
      }
    }
  `,
})
export class JobCostSankeyComponent {
  private readonly i18n = inject(I18nService);

  readonly sankey = input.required<JobCostSankey>();

  /** Id of the node or flow under the pointer / keyboard focus. */
  protected readonly focus = signal<string | null>(null);

  protected readonly layout = computed<SankeyLayout>(() => {
    const data = this.sankey();
    return data.nodes.length === 0
      ? EMPTY_SANKEY_LAYOUT
      : layoutSankey(data, (key) => this.i18n.translate(key));
  });

  private readonly active = computed(() => {
    const focused = this.focus();
    return focused === null ? null : relatedLinkIds(this.layout(), focused);
  });

  private readonly nodeById = computed(
    () => new Map(this.layout().nodes.map((node) => [node.id, node])),
  );

  protected readonly readout = computed<{ label: string; value: string } | null>(() => {
    const focused = this.focus();
    if (focused === null) {
      return null;
    }
    const node = this.nodeById().get(focused);
    if (node !== undefined) {
      return { label: node.label, value: node.value };
    }
    const link = this.layout().links.find((candidate) => candidate.id === focused);
    return link === undefined ? null : { label: this.flowLabel(link), value: link.value };
  });

  protected linkClass(link: SankeyLinkLayout): string {
    const active = this.active();
    const source = this.nodeById().get(link.source);
    const tone = source?.type === 'pool' ? (source.tier ?? 'pool') : 'neutral';
    const state = active === null ? '' : active.has(link.id) ? ' active' : ' dimmed';
    return `sankey-link ${tone}${state}`;
  }

  protected nodeClass(node: SankeyNodeLayout): string {
    return `sankey-node ${node.type}${node.tier === 'general_admin' ? ' general_admin' : ''}`;
  }

  protected linkText(link: SankeyLinkLayout): string {
    return `${this.flowLabel(link)}: ${link.value}`;
  }

  protected nodeText(node: SankeyNodeLayout): string {
    return `${node.label}: ${node.value}`;
  }

  protected labelX(node: SankeyNodeLayout): number {
    return node.column === 0
      ? node.x - 6
      : node.column === 2
        ? node.x + node.width + 6
        : node.x + node.width / 2;
  }

  protected labelY(node: SankeyNodeLayout): number {
    return node.column === 1 ? node.y - 4 : node.y + node.height / 2 + 4;
  }

  protected labelAnchor(node: SankeyNodeLayout): string {
    return node.column === 0 ? 'end' : node.column === 2 ? 'start' : 'middle';
  }

  private flowLabel(link: SankeyLinkLayout): string {
    const nodes = this.nodeById();
    return `${nodes.get(link.source)?.label ?? link.source} → ${nodes.get(link.target)?.label ?? link.target}`;
  }
}
