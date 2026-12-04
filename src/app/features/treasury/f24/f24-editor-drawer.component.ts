import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { F24Section, F24TaxCode } from '@core';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  codesOfSection,
  emptyForm,
  emptyLine,
  F24_SECTIONS,
  F24Form,
  F24LineForm,
  formTotals,
  isFormComplete,
  SECTIONS_WITH_INSTITUTION,
} from './f24-form';

/**
 * Create or edit an F24 delegation: taxpayer data, payment date and the lines of the Erario, INPS, Regioni, IMU and
 * INAIL sections with tributo code, period and amounts. The balance is shown as the lines change; the rules of the form
 * itself (balanced credits, codes per section) are checked by the server when the delegation is validated.
 */
@Component({
  selector: 'app-f24-editor-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzDrawerModule, NzInputModule, NzSelectModule],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzWidth]="1040"
      [nzTitle]="(form().id ? 'F24.EDIT_TITLE' : 'F24.NEW') | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <h3>{{ 'F24.TAXPAYER' | translate }}</h3>
        <div class="grid">
          <div class="field">
            <label for="f24-fiscal-code">{{ 'F24.FISCAL_CODE' | translate }}</label>
            <input id="f24-fiscal-code" nz-input maxlength="16" [ngModel]="form().fiscalCode" (ngModelChange)="patch({ fiscalCode: $event })" />
          </div>
          <div class="field">
            <label for="f24-name">{{ 'F24.NAME' | translate }}</label>
            <input id="f24-name" nz-input maxlength="60" [ngModel]="form().name" (ngModelChange)="patch({ name: $event })" />
          </div>
          <div class="field">
            <label for="f24-first-name">{{ 'F24.FIRST_NAME' | translate }}</label>
            <input id="f24-first-name" nz-input maxlength="60" [ngModel]="form().firstName" (ngModelChange)="patch({ firstName: $event })" />
          </div>
          <div class="field">
            <label for="f24-payment-date">{{ 'F24.PAYMENT_DATE' | translate }}</label>
            <input id="f24-payment-date" nz-input type="date" [ngModel]="form().paymentDate" (ngModelChange)="patch({ paymentDate: $event })" />
          </div>
          <div class="field">
            <label for="f24-birth-date">{{ 'F24.BIRTH_DATE' | translate }}</label>
            <input id="f24-birth-date" nz-input type="date" [ngModel]="form().birthDate" (ngModelChange)="patch({ birthDate: $event })" />
          </div>
          <div class="field">
            <label for="f24-birth-place">{{ 'F24.BIRTH_PLACE' | translate }}</label>
            <input id="f24-birth-place" nz-input maxlength="40" [ngModel]="form().birthPlace" (ngModelChange)="patch({ birthPlace: $event })" />
          </div>
          <div class="field">
            <label for="f24-birth-province">{{ 'F24.BIRTH_PROVINCE' | translate }}</label>
            <input id="f24-birth-province" nz-input maxlength="2" [ngModel]="form().birthProvince" (ngModelChange)="patch({ birthProvince: $event })" />
          </div>
          <div class="field">
            <span class="label">{{ 'F24.GENDER' | translate }}</span>
            <nz-select class="full" nzAllowClear [ngModel]="form().gender || null" (ngModelChange)="patch({ gender: $event ?? '' })">
              <nz-option nzValue="M" nzLabel="M"></nz-option>
              <nz-option nzValue="F" nzLabel="F"></nz-option>
            </nz-select>
          </div>
        </div>

        <h3>{{ 'F24.LINES' | translate }}</h3>
        @for (line of form().lines; track $index; let i = $index) {
          <div class="line">
            <div class="field">
              <span class="label">{{ 'F24.SECTION' | translate }}</span>
              <nz-select class="full" [ngModel]="line.section" (ngModelChange)="changeSection(i, $event)">
                @for (section of sections; track section) {
                  <nz-option [nzValue]="section" [nzLabel]="'F24.SECTIONS.' + section | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <span class="label">{{ 'F24.TAX_CODE' | translate }}</span>
              <nz-select class="full" nzShowSearch [ngModel]="line.taxCode || null" (ngModelChange)="patchLine(i, { taxCode: $event ?? '' })">
                @for (code of codes(line.section); track code.code) {
                  <nz-option [nzValue]="code.code" [nzLabel]="code.code + ' - ' + (code.translation_key | translate)"></nz-option>
                }
              </nz-select>
            </div>
            @if (withInstitution(line)) {
              <div class="field">
                <label [for]="'f24-inst-' + i">{{ 'F24.INSTITUTION' | translate }}</label>
                <input [id]="'f24-inst-' + i" nz-input maxlength="20" [ngModel]="line.institutionCode" (ngModelChange)="patchLine(i, { institutionCode: $event })" />
              </div>
              <div class="field">
                <label [for]="'f24-ref-' + i">{{ 'F24.REFERENCE' | translate }}</label>
                <input [id]="'f24-ref-' + i" nz-input maxlength="20" [ngModel]="line.referenceNumber" (ngModelChange)="patchLine(i, { referenceNumber: $event })" />
              </div>
            }
            <div class="field">
              <label [for]="'f24-period-' + i">{{ 'F24.PERIOD' | translate }}</label>
              <input [id]="'f24-period-' + i" nz-input maxlength="8" [ngModel]="line.referencePeriod" (ngModelChange)="patchLine(i, { referencePeriod: $event })" />
            </div>
            <div class="field">
              <label [for]="'f24-year-' + i">{{ 'F24.YEAR' | translate }}</label>
              <input [id]="'f24-year-' + i" nz-input maxlength="4" [ngModel]="line.referenceYear" (ngModelChange)="patchLine(i, { referenceYear: $event })" />
            </div>
            <div class="field">
              <label [for]="'f24-debit-' + i">{{ 'F24.DEBIT' | translate }}</label>
              <input [id]="'f24-debit-' + i" nz-input inputmode="decimal" [ngModel]="line.debit" (ngModelChange)="patchLine(i, { debit: $event })" />
            </div>
            <div class="field">
              <label [for]="'f24-credit-' + i">{{ 'F24.CREDIT' | translate }}</label>
              <input [id]="'f24-credit-' + i" nz-input inputmode="decimal" [ngModel]="line.credit" (ngModelChange)="patchLine(i, { credit: $event })" />
            </div>
            <button nz-button nzDanger nzSize="small" type="button" [disabled]="form().lines.length === 1" (click)="removeLine(i)">
              {{ 'F24.REMOVE_LINE' | translate }}
            </button>
          </div>
        }
        <button nz-button type="button" (click)="addLine()">{{ 'F24.ADD_LINE' | translate }}</button>

        <p class="totals">
          {{ 'F24.TOTAL_DEBIT' | translate }}: <strong>{{ totals().debit }}</strong> ·
          {{ 'F24.TOTAL_CREDIT' | translate }}: <strong>{{ totals().credit }}</strong> ·
          {{ 'F24.TOTAL_PAYABLE' | translate }}: <strong>EUR {{ totals().payable }}</strong>
        </p>

        <div class="footer">
          <button nz-button type="button" (click)="closed.emit()">{{ 'F24.CANCEL' | translate }}</button>
          <button nz-button nzType="primary" type="button" [nzLoading]="saving()" [disabled]="!complete()" (click)="saved.emit(form())">
            {{ 'F24.SAVE' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
    }
    .line {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      align-items: end;
      padding: 12px;
      margin-bottom: 12px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
    }
    .full {
      width: 100%;
    }
    .field > label,
    .field > .label {
      display: block;
      margin-bottom: 4px;
      font-weight: 500;
    }
    .totals {
      margin-top: 16px;
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class F24EditorDrawerComponent {
  readonly open = input(false);
  readonly initial = input<F24Form>(emptyForm());
  readonly taxCodes = input<readonly F24TaxCode[]>([]);
  readonly saving = input(false);
  readonly closed = output<void>();
  readonly saved = output<F24Form>();

  protected readonly sections = F24_SECTIONS;
  protected readonly form = signal<F24Form>(emptyForm());
  protected readonly totals = computed(() => formTotals(this.form()));
  protected readonly complete = computed(() => isFormComplete(this.form()));

  constructor() {
    effect(() => {
      this.form.set(structuredClone(this.initial()));
    });
  }

  protected codes(section: F24Section): F24TaxCode[] {
    return codesOfSection(this.taxCodes(), section);
  }

  protected withInstitution(line: F24LineForm): boolean {
    return SECTIONS_WITH_INSTITUTION.includes(line.section);
  }

  protected patch(change: Partial<F24Form>): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected patchLine(index: number, change: Partial<F24LineForm>): void {
    this.form.update((current) => ({
      ...current,
      lines: current.lines.map((line, i) => (i === index ? { ...line, ...change } : line)),
    }));
  }

  /** A new section clears the code, which belongs to the previous one. */
  protected changeSection(index: number, section: F24Section): void {
    this.patchLine(index, { section, taxCode: '' });
  }

  protected addLine(): void {
    this.form.update((current) => ({ ...current, lines: [...current.lines, emptyLine()] }));
  }

  protected removeLine(index: number): void {
    this.form.update((current) => ({ ...current, lines: current.lines.filter((_, i) => i !== index) }));
  }
}
