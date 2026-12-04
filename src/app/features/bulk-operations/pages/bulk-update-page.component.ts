import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BulkUpdatePanelComponent } from '../components/bulk-update-panel.component';

/** `/bulk-operations/bulk-update`: the bulk update and rollback center. */
@Component({
  selector: 'app-bulk-update-page',
  imports: [
    RouterLink,
    NzButtonModule,
    PageHeaderComponent,
    TranslatePipe,
    BulkUpdatePanelComponent,
  ],
  styleUrl: '../bulk-operations.scss',
  template: `
    <app-page-header
      [title]="'BULKUI.update.title' | translate"
      [subtitle]="'BULKUI.update.subtitle' | translate"
    ></app-page-header>
    <div class="toolbar">
      <a nz-button routerLink="/bulk-operations">
        <i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i>
        {{ 'BULKUI.wizard.history' | translate }}
      </a>
    </div>
    <app-bulk-update-panel></app-bulk-update-panel>
  `,
})
export class BulkUpdatePageComponent {}
