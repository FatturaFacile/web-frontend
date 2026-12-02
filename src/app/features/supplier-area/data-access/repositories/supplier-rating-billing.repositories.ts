import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { supplierApiBase } from '../../core/supplier-area.config';
import {
  DocumentFormat,
  SelfBillingAgreement,
  SelfBillingDocument,
} from '../../domain/billing.model';
import { VendorRating } from '../../domain/rating.model';
import {
  AgreementDto,
  BillingDocumentDto,
  DataDto,
  VendorRatingDto,
} from '../dto/supplier-area.dto';
import { toAgreement, toBillingDocument, toVendorRating } from '../mappers/rating-billing.mapper';

/** The own vendor rating of the supplier (never other suppliers, the profile or internal notes). */
@Injectable()
export class SupplierRatingRepository {
  private readonly http = inject(HttpClient);

  rating(): Observable<VendorRating> {
    return this.http
      .get<DataDto<VendorRatingDto>>(`${supplierApiBase()}/vendor-rating`)
      .pipe(map((response) => toVendorRating(response.data)));
  }
}

/** Self-billing: the agreements the supplier accepts online and the documents issued on its behalf. */
@Injectable()
export class SupplierBillingRepository {
  private readonly http = inject(HttpClient);

  agreements(): Observable<SelfBillingAgreement[]> {
    return this.http
      .get<DataDto<AgreementDto[]>>(`${supplierApiBase()}/self-billing/agreements`)
      .pipe(map((response) => response.data.map(toAgreement)));
  }

  /** Electronic acceptance: recorded once, with the time and the address of the request. */
  accept(agreementId: string): Observable<SelfBillingAgreement> {
    return this.http
      .post<DataDto<AgreementDto>>(`${supplierApiBase()}/self-billing/agreements/${agreementId}/accept`, {
        accepted: true,
      })
      .pipe(map((response) => toAgreement(response.data)));
  }

  documents(): Observable<SelfBillingDocument[]> {
    return this.http
      .get<DataDto<BillingDocumentDto[]>>(`${supplierApiBase()}/self-billing/documents`)
      .pipe(map((response) => response.data.map(toBillingDocument)));
  }

  document(id: string): Observable<SelfBillingDocument> {
    return this.http
      .get<DataDto<BillingDocumentDto>>(`${supplierApiBase()}/self-billing/documents/${id}`)
      .pipe(map((response) => toBillingDocument(response.data)));
  }

  download(id: string, format: DocumentFormat): Observable<HttpResponse<Blob>> {
    return this.http.get(`${supplierApiBase()}/self-billing/documents/${id}/download/${format}`, {
      observe: 'response',
      responseType: 'blob',
    });
  }
}
