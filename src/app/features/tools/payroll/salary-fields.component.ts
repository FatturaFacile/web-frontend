import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { HOLIDAY_CANTONS } from '@core/models/tool-calculators.model';
import { PAYROLL_TOOL_YEARS } from '@core/models/tool-payroll.model';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { ParsedSalary, PayrollSalaryState } from './payroll-state';

/** The salary fields both payroll tools start with. */
@Component({
  selector: 'app-salary-fields',
  imports: [FormsModule, NzFormModule, NzGridModule, NzInputModule, NzSelectModule, TranslatePipe],
  templateUrl: './salary-fields.component.html',
  styleUrl: '../tool-page.scss',
})
export class SalaryFieldsComponent {
  readonly state = input.required<PayrollSalaryState>();
  readonly invalid = input.required<ParsedSalary['invalid']>();
  /** The label of the monthly pension amount, which is the employee's or the employer's. */
  readonly bvgLabelKey = input.required<string>();
  /** The cantons offered. */
  readonly cantons = input<readonly string[]>(HOLIDAY_CANTONS);

  readonly changed = output<Partial<PayrollSalaryState>>();

  protected readonly years = PAYROLL_TOOL_YEARS;
  protected readonly salaries: readonly number[] = [12, 13];
}
