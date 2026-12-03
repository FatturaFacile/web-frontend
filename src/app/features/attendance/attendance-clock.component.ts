import { Component } from '@angular/core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AttendanceClockWidgetComponent } from './attendance-clock-widget.component';

/** `/attendance/clock`: the clock of the signed-in employee. */
@Component({
  selector: 'app-attendance-clock',
  imports: [PageHeaderComponent, TranslatePipe, AttendanceClockWidgetComponent],
  template: `
    <app-page-header
      [title]="'ATTENDANCE.CLOCK_TITLE' | translate"
      [subtitle]="'ATTENDANCE.CLOCK_SUBTITLE' | translate"
    ></app-page-header>
    <app-attendance-clock-widget></app-attendance-clock-widget>
  `,
})
export class AttendanceClockComponent {}
