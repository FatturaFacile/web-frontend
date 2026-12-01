import { Component, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { UniCareer, UniversitySisApiService } from '@core';
import { TranslatePipe } from '@shared';
import { UniPersonaStore } from './university.stores';

/**
 * Picks the student career the page works on. Staff search every career by name or matricola; a student works on the own career, so the picker is hidden
 * (and shows the name only when the student has several careers).
 */
@Component({
  selector: 'app-uni-career-picker',
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  styleUrl: './university.scss',
  template: `
    @if (persona.staff() || options().length > 1) {
      <label class="field" for="uni-career-picker">
        <span>{{ 'UNI.UI.common.student' | translate }}</span>
        <nz-select
          nzId="uni-career-picker"
          nzShowSearch
          nzServerSearch
          data-test="career-picker"
          [nzPlaceHolder]="'UNI.UI.common.searchStudent' | translate"
          [ngModel]="persona.careerId()"
          (ngModelChange)="persona.selectCareer($event)"
          (nzOnSearch)="search($event)"
        >
          @for (career of options(); track career.id) {
            <nz-option [nzValue]="career.id" [nzLabel]="label(career)"></nz-option>
          }
        </nz-select>
      </label>
    }
  `,
})
export class UniCareerPickerComponent implements OnInit {
  protected readonly persona = inject(UniPersonaStore);
  private readonly api = inject(UniversitySisApiService);
  protected readonly options = signal<UniCareer[]>([]);

  constructor() {
    effect(() => {
      const me = this.persona.me();
      if (me !== null && !this.persona.staff()) {
        untracked(() => this.options.set(me.careers));
      }
    });
  }

  ngOnInit(): void {
    void this.persona.load().then(() => {
      if (this.persona.staff()) {
        this.search('');
      }
    });
  }

  protected label(career: UniCareer): string {
    return `${career.last_name} ${career.first_name}${career.matricola_number === null ? '' : ` · ${career.matricola_number}`}`;
  }

  protected search(term: string): void {
    this.api.listCareers({ q: term, per_page: 30 }).subscribe({
      next: (page) => {
        const selected = this.persona.careerId();
        const known = this.options().find((career) => career.id === selected);
        this.options.set(
          known !== undefined && !page.items.some((career) => career.id === known.id)
            ? [known, ...page.items]
            : page.items,
        );
      },
      error: () => this.options.set([]),
    });
  }
}
