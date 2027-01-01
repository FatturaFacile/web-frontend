import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { QualificationApiService } from '@data-access/supplier-portal/qualification-api.service';
import { EMPTY_PAGE_META } from '@domain/supplier-portal/common.models';
import { i18nStub } from '../../supplier-area/testing/supplier-area-fixtures';
import { ComplianceReviewPageComponent } from './compliance-review.page';

describe('ComplianceReviewPageComponent', () => {
  it('asks for the documents waiting for review first', () => {
    const documents = vi.fn(() => of({ items: [], meta: EMPTY_PAGE_META }));
    TestBed.configureTestingModule({
      imports: [ComplianceReviewPageComponent],
      providers: [
        provideRouter([]),
        { provide: QualificationApiService, useValue: { documents, catalogue: () => of([]), seedStandardDocuments: () => of(undefined) } },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });

    TestBed.createComponent(ComplianceReviewPageComponent).detectChanges();

    expect(documents).toHaveBeenCalledWith({ verificationStatus: 'PENDING_REVIEW', criticality: null, page: 1, perPage: 25 });
  });
});
