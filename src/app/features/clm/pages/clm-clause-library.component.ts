import { Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateService } from '@core';
import { ClmClauseCategory, ClmClauseTemplate, ClmGoverningLaw } from '@domain/clm/clm-contract.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ClmClauseLibraryStore } from '../state/clm-clause-library.store';

@Component({
  selector: 'app-clm-clause-library',
  templateUrl: './clm-clause-library.component.html',
  styleUrl: './clm-clause-library.component.scss',
  providers: [ClmClauseLibraryStore],
  imports: [
    ReactiveFormsModule,
    NzCardModule,
    NzTableModule,
    NzTagModule,
    NzButtonModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
})
export class ClmClauseLibraryComponent implements OnInit {
  protected readonly store = inject(ClmClauseLibraryStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly drawerVisible = signal(false);
  readonly editingId = signal<string | null>(null);

  readonly categories: readonly ClmClauseCategory[] = [
    'PaymentTerms',
    'AutoRenewal',
    'LiabilityCap',
    'Jurisdiction',
    'SLA',
    'Indexation',
    'Confidentiality',
    'Termination',
    'Other',
  ];
  readonly governingLaws: readonly ClmGoverningLaw[] = ['CH_OR', 'IT_CC', 'OTHER'];

  readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(64)]],
    category: ['Other' as ClmClauseCategory, [Validators.required]],
    governing_law: ['CH_OR' as ClmGoverningLaw, [Validators.required]],
    is_onerous_art_1341: [false],
    title_it: ['', [Validators.required]],
    body_it: ['', [Validators.required]],
    title_en: [''],
    body_en: [''],
    title_de: [''],
    body_de: [''],
    title_fr: [''],
    body_fr: [''],
  });

  ngOnInit(): void {
    void this.store.loadTemplates();
  }

  openCreate(): void {
    this.editingId.set(null);
    this.form.reset({
      code: '',
      category: 'Other',
      governing_law: 'CH_OR',
      is_onerous_art_1341: false,
      title_it: '',
      body_it: '',
      title_en: '',
      body_en: '',
      title_de: '',
      body_de: '',
      title_fr: '',
      body_fr: '',
    });
    this.drawerVisible.set(true);
  }

  openEdit(tpl: ClmClauseTemplate): void {
    this.editingId.set(tpl.id);
    this.form.patchValue({
      code: tpl.code,
      category: tpl.category,
      governing_law: tpl.governing_law,
      is_onerous_art_1341: tpl.is_onerous_art_1341,
      title_it: tpl.title_translations?.['it'] ?? tpl.title,
      body_it: tpl.body_translations?.['it'] ?? tpl.body,
      title_en: tpl.title_translations?.['en'] ?? tpl.title,
      body_en: tpl.body_translations?.['en'] ?? tpl.body,
      title_de: tpl.title_translations?.['de'] ?? '',
      body_de: tpl.body_translations?.['de'] ?? '',
      title_fr: tpl.title_translations?.['fr'] ?? '',
      body_fr: tpl.body_translations?.['fr'] ?? '',
    });
    this.drawerVisible.set(true);
  }

  async submitForm(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const ok = await this.store.saveTemplate(
      {
        code: raw.code.trim(),
        category: raw.category,
        governing_law: raw.governing_law,
        is_onerous_art_1341: raw.is_onerous_art_1341,
        title: raw.title_en.trim() || raw.title_it.trim(),
        body: raw.body_en.trim() || raw.body_it.trim(),
        title_translations: {
          it: raw.title_it.trim(),
          en: raw.title_en.trim() || raw.title_it.trim(),
          de: raw.title_de.trim() || raw.title_it.trim(),
          fr: raw.title_fr.trim() || raw.title_it.trim(),
        },
        body_translations: {
          it: raw.body_it.trim(),
          en: raw.body_en.trim() || raw.body_it.trim(),
          de: raw.body_de.trim() || raw.body_it.trim(),
          fr: raw.body_fr.trim() || raw.body_it.trim(),
        },
      },
      this.editingId(),
    );

    if (ok) {
      this.drawerVisible.set(false);
      this.message.success(this.translate.instant('CLM.MSG.CLAUSE_SAVED'));
    } else {
      this.message.error(this.translate.instant('CLM.ERR.ACTION_FAILED'));
    }
  }

  async deleteTemplate(id: string): Promise<void> {
    const ok = await this.store.deleteTemplate(id);
    if (ok) {
      this.message.success(this.translate.instant('CLM.MSG.CLAUSE_DELETED'));
    } else {
      this.message.error(this.translate.instant('CLM.ERR.ACTION_FAILED'));
    }
  }
}
