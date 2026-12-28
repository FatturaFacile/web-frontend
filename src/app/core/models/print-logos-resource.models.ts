/** DTOs of the `PRINT_LOGOS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface PrintLogo {
  name?: string;
  path?: string;
  content_type?: string;
  size_bytes?: number;
  uploaded_at?: string;
  in_use?: boolean;
}

export interface CreateLogoRequest {
  file: File;
}
