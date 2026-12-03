import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PrivateSchoolsService } from '../../services/private-schools.service';

@Component({
  selector: 'app-class-register',
  standalone: true,
  imports: [FormsModule, NzCardModule, NzTabsModule, NzButtonModule, NzInputModule, NzSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-card nzTitle="Electronic Class Register (Tablet-Friendly)">
      <nz-tabs>
        <nz-tab nzTitle="Lesson Sign-In & Topics">
          <div style="display: flex; flex-direction: column; gap: 12px; max-width: 520px;">
            <input nz-input placeholder="Class ID" [(ngModel)]="classId" />
            <input nz-input placeholder="Subject ID" [(ngModel)]="subjectId" />
            <input nz-input placeholder="Topic Covered" [(ngModel)]="topicCovered" />
            <input nz-input placeholder="Homework Assigned" [(ngModel)]="homeworkAssigned" />
            <button nz-button nzType="primary" (click)="submitLesson()">Sign In Lesson</button>
          </div>
        </nz-tab>
        <nz-tab nzTitle="Multi-Scale Gradebook">
          <div style="display: flex; flex-direction: column; gap: 12px; max-width: 520px;">
            <nz-select [(ngModel)]="gradingSystem">
              <nz-option nzValue="it_decimal" nzLabel="Italy (1-10 Decimal)"></nz-option>
              <nz-option nzValue="ch_half_point" nzLabel="Switzerland (1-6 Half-Point)"></nz-option>
              <nz-option nzValue="ib_diploma" nzLabel="IB Diploma (1-7)"></nz-option>
              <nz-option nzValue="a_level" nzLabel="A-Level (A*-U)"></nz-option>
            </nz-select>
            <input nz-input placeholder="Student ID" [(ngModel)]="studentId" />
            <input nz-input placeholder="Grade Value (e.g. 8.5, 5.5, 7, A*)" [(ngModel)]="rawGrade" />
            <button nz-button nzType="primary" (click)="submitGrade()">Record Grade</button>
          </div>
        </nz-tab>
      </nz-tabs>
    </nz-card>
  `,
})
export class ClassRegisterComponent {
  private readonly schoolService = inject(PrivateSchoolsService);

  readonly classId = signal('');
  readonly subjectId = signal('');
  readonly topicCovered = signal('');
  readonly homeworkAssigned = signal('');
  readonly gradingSystem = signal<'it_decimal' | 'ch_half_point' | 'ib_diploma' | 'a_level'>('it_decimal');
  readonly studentId = signal('');
  readonly rawGrade = signal('');

  submitLesson(): void {
    this.schoolService
      .signInLesson({
        academic_year_id: this.schoolService.academicYears()[0]?.id ?? '',
        class_id: this.classId(),
        subject_id: this.subjectId(),
        lesson_date: new Date().toISOString().slice(0, 10),
        hour_slot: 1,
        topic_covered: this.topicCovered(),
        homework_assigned: this.homeworkAssigned(),
      })
      .subscribe();
  }

  submitGrade(): void {
    this.schoolService
      .storeGrade({
        academic_year_id: this.schoolService.academicYears()[0]?.id ?? '',
        student_id: this.studentId(),
        class_id: this.classId(),
        subject_id: this.subjectId(),
        term_period: 'term_1',
        grading_system: this.gradingSystem(),
        raw_value: this.rawGrade(),
      })
      .subscribe();
  }
}
