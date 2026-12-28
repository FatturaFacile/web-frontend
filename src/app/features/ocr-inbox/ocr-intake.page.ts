import { OcrIntakeResourceService } from '@core/api/ocr-intake-resource.service';
import { act, ResourcePageConfig, rf, req } from '@shared';

const DOCUMENT_CATEGORIES = [
  'supplier_invoice',
  'credit_note',
  'expense_receipt',
  'delivery_note',
  'other',
] as const;

/** Sends a picture or a document of the document manager to the extraction queue; the queue itself is the AI inbox. */
export const OCR_INTAKE_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.OCR_INTAKE',
  api: OcrIntakeResourceService,
  tabs: [
    {
      id: 'ocr-capture',
      titleKey: 'RES.P.ocr_capture',
      module: 'ocr_capture',
      list: { path: '', columns: [] },
      toolbar: [
        act('POST', 'RES.A.ocr_capture', '/ocr-inbox/capture', {
          fields: [
            req(rf.file('file')),
            rf.select('document_category', DOCUMENT_CATEGORIES),
            rf.text('client_reference', { maxLength: 120 }),
          ],
          showResult: true,
        }),
      ],
    },
    {
      id: 'ocr-enqueue',
      titleKey: 'RES.P.ocr_enqueue',
      module: 'ocr_inbox',
      list: { path: '', columns: [] },
      toolbar: [
        act('POST', 'RES.A.ocr_enqueue', '/ocr-inbox/documents', {
          fields: [
            req(rf.uuid('dms_document_id')),
            rf.select('document_category', DOCUMENT_CATEGORIES),
          ],
          showResult: true,
        }),
      ],
    },
  ],
};
