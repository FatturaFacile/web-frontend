import { Component, input, output } from '@angular/core';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { IpFamily } from '@core';
import { TranslatePipe } from '@shared';
import { AnnuitiesPanelComponent } from './annuities-panel.component';
import { AwardsPanelComponent } from './awards-panel.component';
import { FamilyGeneralPanelComponent } from './family-general-panel.component';
import { FilingsPanelComponent } from './filings-panel.component';

/** Detail drawer of an IP family: general information and timeline, filings, annuities and employee inventor awards. */
@Component({
  selector: 'app-ip-family-drawer',
  imports: [
    AnnuitiesPanelComponent,
    AwardsPanelComponent,
    FamilyGeneralPanelComponent,
    FilingsPanelComponent,
    TranslatePipe,
    NzDrawerModule,
    NzTabsModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="1000"
      [nzTitle]="
        (familyId()
          ? 'intellectualProperty.family.titleEdit'
          : 'intellectualProperty.family.titleNew'
        ) | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (familyId(); as id) {
          <nz-tabs>
            <nz-tab [nzTitle]="'intellectualProperty.tab.general' | translate">
              <ng-template nzTabContent>
                <app-ip-family-general-panel
                  [familyId]="id"
                  (saved)="changed.emit()"
                ></app-ip-family-general-panel>
              </ng-template>
            </nz-tab>
            <nz-tab [nzTitle]="'intellectualProperty.tab.filings' | translate">
              <ng-template nzTabContent>
                <app-ip-filings-panel [familyId]="id"></app-ip-filings-panel>
              </ng-template>
            </nz-tab>
            <nz-tab [nzTitle]="'intellectualProperty.tab.annuities' | translate">
              <ng-template nzTabContent>
                <app-ip-annuities-panel [familyId]="id"></app-ip-annuities-panel>
              </ng-template>
            </nz-tab>
            <nz-tab [nzTitle]="'intellectualProperty.tab.awards' | translate">
              <ng-template nzTabContent>
                <app-ip-awards-panel [familyId]="id"></app-ip-awards-panel>
              </ng-template>
            </nz-tab>
          </nz-tabs>
        } @else {
          <app-ip-family-general-panel
            [familyId]="null"
            (saved)="onCreated($event)"
          ></app-ip-family-general-panel>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class FamilyDrawerComponent {
  readonly visible = input(false);
  readonly familyId = input<string | null>(null);
  readonly closed = output<void>();
  readonly changed = output<void>();
  /** A new family was saved: the drawer goes on with its tabs. */
  readonly created = output<string>();

  onCreated(family: IpFamily): void {
    this.changed.emit();
    this.created.emit(family.id);
  }
}
