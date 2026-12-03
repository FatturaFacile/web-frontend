import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RavvedimentoPanelComponent } from './ravvedimento-panel.component';

/** Standalone ravvedimento operoso simulator: the same calculator as the F24 editor drawer, with a target F24 chosen after the simulation. */
@Component({
  selector: 'app-ravvedimento-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, RavvedimentoPanelComponent, TranslatePipe],
  styleUrl: './tax-payments.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAXPAY_RAVVEDIMENTO' | translate"
      [subtitle]="'TAXPAY.UI.ravv_page_hint' | translate"
    ></app-page-header>
    <app-ravvedimento-panel [inline]="true" />
  `,
})
export class RavvedimentoPageComponent {}
