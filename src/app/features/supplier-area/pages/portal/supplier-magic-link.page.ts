import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SUPPLIER_AREA_LOGIN_PATH, SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { SupplierPortalUser } from '../../domain/auth.model';
import { isMagicSecondFactor, magicLandingPath, MagicExchange } from '../../domain/portal-extras.model';

/** The session of a magic link has no portal user: the supplier company is the identity, with the rights of a team member. */
export function magicSessionUser(exchange: MagicExchange): SupplierPortalUser {
  return {
    id: exchange.supplier.id,
    name: exchange.supplier.company_name,
    email: '',
    orgRole: 'LOGISTICS',
    status: 'ACTIVE',
    locale: null,
    twoFactorEnabled: false,
    twoFactorMethod: null,
    lastLoginAt: null,
    invitedAt: null,
  };
}

/**
 * `/supplier-area/magic?magic=...`: the landing page of the link a buyer mailed. The single-use link is exchanged for a
 * session, removed from the address bar, and the supplier lands on the request or order the link was sent for.
 */
@Component({
  selector: 'app-supplier-magic-link-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzSpinModule, SupplierTranslatePipe],
  template: `
    @if (error(); as message) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_SELF.MAGIC.FAILED' | st" [nzDescription]="message" role="alert" />
    } @else {
      <div class="wait" role="status"><nz-spin nzSimple /> {{ 'SUPPLIER_SELF.MAGIC.SIGNING_IN' | st }}</div>
    }
  `,
  styles: `
    .wait {
      display: grid;
      place-items: center;
      padding: 48px;
    }
  `,
})
export class SupplierMagicLinkPageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly session = inject(SupplierSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly errors = inject(SupplierErrorFormatter);

  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('magic');
    if (token === null || token.length < 32) {
      void this.router.navigate([SUPPLIER_AREA_LOGIN_PATH]);
      return;
    }

    this.repository.exchange(token).subscribe({
      next: (exchange) => {
        if (isMagicSecondFactor(exchange)) {
          // The login page asks the second step and then opens what the link was sent for.
          void this.router.navigate([SUPPLIER_AREA_LOGIN_PATH], {
            replaceUrl: true,
            queryParams: { returnUrl: `${SUPPLIER_AREA_PATH}/${magicLandingPath(exchange)}` },
            state: { secondFactor: { token: exchange.second_factor_token, method: exchange.method } },
          });
          return;
        }
        this.session.start(exchange.token, exchange.expires_at, magicSessionUser(exchange));
        this.session.setSupplier({ id: exchange.supplier.id, companyName: exchange.supplier.company_name, tenantId: null });
        void this.router.navigateByUrl(`${SUPPLIER_AREA_PATH}/${magicLandingPath(exchange)}`, { replaceUrl: true });
      },
      error: (cause: unknown) => this.error.set(this.errors.message(cause)),
    });
  }
}
