import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ProcurementApiService,
  SupplierDocumentRequirement,
  SupplierPortalApiService,
  TranslateService,
} from '@core';
import { SupplierPortalExtraApiService } from '@core/api/supplier-portal-extra-api.service';
import { icons } from '../../icons-provider';
import { SupplierDocumentPreviewComponent } from './document-preview.component';
import { SupplierDocumentUploadComponent } from './document-upload.component';
import { RequirementEditorComponent } from './requirement-editor.component';

const REQUIREMENT: SupplierDocumentRequirement = {
  id: 'req-1',
  code: 'DURC',
  name: 'DURC',
  country: 'IT',
  is_mandatory: true,
  requires_expiry: true,
  validity_days: 120,
  alert_days: 30,
  is_active: true,
  sort_order: 1,
};

describe('Supplier document forms', () => {
  const api = {
    createDocumentRequirement: vi.fn(),
    updateDocumentRequirement: vi.fn(),
    submitDocument: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [RequirementEditorComponent, SupplierDocumentUploadComponent],
      providers: [
        provideNzIcons(icons),
        { provide: SupplierPortalExtraApiService, useValue: api },
        { provide: ProcurementApiService, useValue: { getSuppliers: () => of({ data: [] }) } },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TranslateService, useValue: { instant: (key: string) => key, translate: (key: string) => key } },
      ],
    });
  });

  it('changes a requirement and clears the fields that were emptied', () => {
    api.updateDocumentRequirement.mockReturnValue(of({ data: REQUIREMENT }));
    const fixture: ComponentFixture<RequirementEditorComponent> = TestBed.createComponent(RequirementEditorComponent);
    fixture.componentRef.setInput('requirement', REQUIREMENT);
    fixture.detectChanges();

    fixture.componentInstance.form.patchValue({ country: '', validity_days: '' });
    fixture.componentInstance.save();

    expect(api.updateDocumentRequirement).toHaveBeenCalledWith(
      'req-1',
      expect.objectContaining({ code: 'DURC', country: null, validity_days: null, alert_days: 30, criticality: 'medium' }),
    );
  });

  it('files a document only with a file chosen', () => {
    api.submitDocument.mockReturnValue(of({ data: {} }));
    const fixture = TestBed.createComponent(SupplierDocumentUploadComponent);
    fixture.componentRef.setInput('requirements', [REQUIREMENT]);
    fixture.detectChanges();
    fixture.componentInstance.form.patchValue({ supplier_id: 's1', requirement_id: 'req-1' });

    fixture.componentInstance.save();
    expect(api.submitDocument).not.toHaveBeenCalled();

    const file = new File(['x'], 'durc.pdf', { type: 'application/pdf' });
    fixture.componentInstance.file.set(file);
    fixture.componentInstance.save();

    expect(api.submitDocument).toHaveBeenCalledWith(expect.objectContaining({ supplier_id: 's1', requirement_id: 'req-1', file }));
  });
});

describe('SupplierDocumentPreviewComponent', () => {
  it('shows the file of the preview route', () => {
    const previewDocument = vi.fn().mockReturnValue(of(new Blob(['x'], { type: 'application/pdf' })));
    TestBed.configureTestingModule({
      imports: [SupplierDocumentPreviewComponent],
      providers: [
        provideNzIcons(icons),
        { provide: SupplierPortalApiService, useValue: { previewDocument } },
        { provide: TranslateService, useValue: { instant: (key: string) => key, translate: (key: string) => key } },
      ],
    });
    const fixture = TestBed.createComponent(SupplierDocumentPreviewComponent);
    fixture.componentRef.setInput('document', { id: 'doc-1', original_name: 'durc.pdf' });
    fixture.detectChanges();

    expect(previewDocument).toHaveBeenCalledWith('doc-1');
    fixture.destroy();
  });
});
