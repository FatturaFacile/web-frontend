/** DTOs of the `PLATFORM_FIGURES_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface DashboardKpis {
  contacts: number;
  products: number;
  invoices: number;
  invoiced_last12_months: string;
  generated_at: string;
}
