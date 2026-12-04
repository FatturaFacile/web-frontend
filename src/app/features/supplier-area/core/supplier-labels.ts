import { inject, Injectable } from '@angular/core';
import { DossierRequirement } from '../domain/qualification.model';
import { RatingHint } from '../domain/rating.model';
import { SupplierTranslator } from './supplier-translator.service';

/** Texts of the data the API names by code or key (documents of the checklist, KPI, status of an order, ...). */
@Injectable({ providedIn: 'root' })
export class SupplierLabels {
  private readonly translator = inject(SupplierTranslator);

  /** The translated name of a document: its own key, the one of its code, else the name the buyer typed. */
  documentName(requirement: Pick<DossierRequirement, 'code' | 'name' | 'nameKey'>): string {
    return this.documentNameOf(requirement.code, requirement.name, requirement.nameKey);
  }

  documentNameOf(code: string, fallback: string | null = null, nameKey: string | null = null): string {
    return (
      (nameKey ? this.translator.find(nameKey) : null) ??
      this.translator.find(`SUPPLIER_QUALIFICATION.DOC.${code}.NAME`) ??
      fallback ??
      code
    );
  }

  documentDescription(requirement: Pick<DossierRequirement, 'code' | 'descriptionKey'>): string | null {
    return (
      (requirement.descriptionKey ? this.translator.find(requirement.descriptionKey) : null) ??
      this.translator.find(`SUPPLIER_QUALIFICATION.DOC.${requirement.code}.DESCRIPTION`)
    );
  }

  /**
   * Improvement hint of the rating: the dictionary text of its code with the parameters in the language of the page
   * (document codes and block reasons are translated here); the server's own sentence is the fallback.
   */
  hintText(hint: RatingHint): string {
    const params: Record<string, string | number> = { ...hint.params };
    const reason = params['reason'];
    if (typeof reason === 'string') {
      params['reason'] = this.translator.find(`VENDOR_RATING.REASON.${reason.toUpperCase()}`) ?? reason;
    }
    const document = params['document'];
    if (typeof document === 'string') {
      params['document'] = this.documentNameOf(document);
    }
    if (hint.kpi) {
      params['kpi'] = this.translator.find(`VENDOR_RATING.KPI.${hint.kpi.toUpperCase()}.NAME`) ?? params['kpi'] ?? hint.kpi;
    }
    return this.translator.find(`VENDOR_RATING.HINT.${hint.code}`, params) ?? hint.message;
  }

  /** Text of a status code under a dictionary prefix, or the code itself when the dictionary has no text for it. */
  status(prefix: string, value: string | null, upper = false): string {
    if (value === null || value === '') {
      return '';
    }
    return this.translator.find(`${prefix}.${upper ? value.toUpperCase() : value}`) ?? value;
  }
}
