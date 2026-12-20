import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';

const ROTAS_AUTH = ['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/logout', '/api/v1/auth/pre-cadastro'];

/**
 * Anexa o Bearer token às chamadas /api e, num 401, tenta UMA renovação via cookie antes de
 * repetir a requisição. Se a renovação falhar, manda para o login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!req.url.startsWith('/api/') || ROTAS_AUTH.some((r) => req.url.startsWith(r))) {
    return next(req);
  }

  const comToken = (t: string | null) => (t ? req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }) : req);

  return next(comToken(auth.accessToken)).pipe(
    catchError((erro: unknown) => {
      if (!(erro instanceof HttpErrorResponse) || erro.status !== 401) {
        return throwError(() => erro);
      }
      return auth.renovar().pipe(
        switchMap((novo) => {
          if (!novo) {
            void router.navigate(['/login'], { queryParams: { expirou: 1 } });
            return throwError(() => erro);
          }
          return next(comToken(novo));
        }),
      );
    }),
  );
};

const redirecionarParaLogin = (estado: { url: string }): ReturnType<Router['createUrlTree']> => {
  const router = inject(Router);
  return router.createUrlTree(['/login'], { queryParams: { voltar: estado.url } });
};

export const autenticadoGuard: CanActivateFn = (_r, estado) => {
  const auth = inject(AuthService);
  return auth.autenticado() ? true : redirecionarParaLogin(estado);
};

export const autenticadoChildGuard: CanActivateChildFn = (_r, estado) => {
  const auth = inject(AuthService);
  return auth.autenticado() ? true : redirecionarParaLogin(estado);
};

export const adminGuard: CanActivateFn = () =>
  inject(AuthService).ehAdmin() ? true : inject(Router).createUrlTree(['/app']);

export const visitanteGuard: CanActivateFn = () =>
  inject(AuthService).autenticado() ? inject(Router).createUrlTree(['/app']) : true;
