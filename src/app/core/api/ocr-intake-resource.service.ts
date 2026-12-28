import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { ApiResponse } from '../models/api.models';
import {
  CaptureRequest,
  OcrJob,
  CreateDocumentRequest,
} from '../models/ocr-intake-resource.models';
import { toFormData } from './resource-api.service';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `OCR_INTAKE_PAGE` screen. */
@Service()
export class OcrIntakeResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('POST', '/ocr-inbox/capture', ({ body }) => this.capture(body as CaptureRequest)),
    resourceRoute('POST', '/ocr-inbox/documents', ({ body }) =>
      this.createDocument(body as CreateDocumentRequest),
    ),
  ];

  /** Files a picture (file: jpg, jpeg, png, webp or pdf) or the pictures of up to 20 pages (pages[]: jpg, jpeg or png, joined into one PDF file) and reads them. Sending the same client_reference again returns the job that exists. Send an "Idempotency-Key" header to make retries safe. */
  capture(body: CaptureRequest): Observable<ApiResponse<OcrJob>> {
    return this.http.post<ApiResponse<OcrJob>>(`${this.base}/ocr-inbox/capture`, toFormData(body));
  }

  /** Queues a document of the document manager for extraction. A document that already has a job that is not finished returns that job. Send an "Idempotency-Key" header to make retries safe. */
  createDocument(body: CreateDocumentRequest): Observable<ApiResponse<OcrJob>> {
    return this.http.post<ApiResponse<OcrJob>>(`${this.base}/ocr-inbox/documents`, body);
  }
}
