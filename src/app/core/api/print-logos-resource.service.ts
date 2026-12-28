import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import { PrintLogo, CreateLogoRequest } from '../models/print-logos-resource.models';
import { ResourcePageQuery } from '../models/resource.model';
import { toFormData } from './resource-api.service';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `PRINT_LOGOS_PAGE` screen. */
@Service()
export class PrintLogosResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/print-templates/letterhead-profiles/logos', ({ query }) =>
      this.listLogos(query as ResourcePageQuery),
    ),
    resourceRoute('POST', '/print-templates/letterhead-profiles/logos', ({ body }) =>
      this.createLogo(body as CreateLogoRequest),
    ),
    resourceRoute('DELETE', '/print-templates/letterhead-profiles/logos/{name}', ({ params }) =>
      this.deleteLogo(params['name']),
    ),
  ];

  /** Lists the logos of the company, the newest first. */
  listLogos(query: ResourcePageQuery = {}): Observable<ApiResponse<PrintLogo[]>> {
    return this.http.get<ApiResponse<PrintLogo[]>>(
      `${this.base}/print-templates/letterhead-profiles/logos`,
      { params: toHttpParams(query) },
    );
  }

  /** Uploads a logo (multipart "file": png, jpg, jpeg, gif or svg, up to 2048 kilobytes). */
  createLogo(body: CreateLogoRequest): Observable<ApiResponse<PrintLogo>> {
    return this.http.post<ApiResponse<PrintLogo>>(
      `${this.base}/print-templates/letterhead-profiles/logos`,
      toFormData(body),
    );
  }

  /** Deletes a logo that no letterhead profile uses (409 logo_in_use otherwise). */
  deleteLogo(name: string): Observable<ApiResponse<unknown>> {
    return this.http.delete<ApiResponse<unknown>>(
      `${this.base}/print-templates/letterhead-profiles/logos/${encodeURIComponent(name)}`,
    );
  }
}
