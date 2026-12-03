import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { supplierApiBase } from '../../core/supplier-area.config';
import {
  DocumentUpload,
  Dossier,
  DossierDocument,
} from '../../domain/qualification.model';
import { DataDto, DossierDocumentDto, DossierDto } from '../dto/supplier-area.dto';
import { toDossier, toDossierDocument, toUploadFormData } from '../mappers/qualification.mapper';

/** Compliance dossier of the supplier: checklist, history of a document, upload and file download. */
@Injectable()
export class SupplierQualificationRepository {
  private readonly http = inject(HttpClient);

  dossier(): Observable<Dossier> {
    return this.http
      .get<DataDto<DossierDto>>(`${supplierApiBase()}/dossier`)
      .pipe(map((response) => toDossier(response.data)));
  }

  /** Every version of the document of a requirement, newest first. */
  history(requirementId: string): Observable<DossierDocument[]> {
    return this.http
      .get<DataDto<DossierDocumentDto[]>>(`${supplierApiBase()}/dossier/requirements/${requirementId}/history`)
      .pipe(map((response) => response.data.map(toDossierDocument)));
  }

  /** New document, or the renewal of one: the server supersedes the version still waiting for review. */
  upload(upload: DocumentUpload): Observable<DossierDocument> {
    return this.http
      .post<DataDto<DossierDocumentDto>>(`${supplierApiBase()}/documents`, toUploadFormData(upload))
      .pipe(map((response) => toDossierDocument(response.data)));
  }

  /** The file is fetched with the bearer header (a plain link could not carry it) and saved from the blob. */
  file(documentId: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`${supplierApiBase()}/dossier/documents/${documentId}/file`, {
      observe: 'response',
      responseType: 'blob',
    });
  }
}
