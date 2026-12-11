import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable, ReplaySubject, isObservable } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { permissionGuard } from './permission.guard';

describe('permissionGuard', () => {
  const granted = signal<string[]>([]);
  let ready: ReplaySubject<void>;

  const run = (permission?: string) => {
    const route = { data: permission ? { permission } : {} } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() => permissionGuard(route, {} as RouterStateSnapshot));
  };

  beforeEach(() => {
    granted.set([]);
    ready = new ReplaySubject<void>(1);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { permissionsReady: () => ready.asObservable(), hasPermission: (code: string) => granted().includes(code) } }
      ]
    });
  });

  it('lets routes without a required permission straight through', () => {
    expect(run()).toBeTrue();
  });

  it('waits for the permissions to load instead of judging an empty list (hard refresh / deep link)', () => {
    const outcome = run('USER_VIEW') as Observable<boolean | UrlTree>;
    expect(isObservable(outcome)).toBeTrue();

    const results: Array<boolean | UrlTree> = [];
    outcome.subscribe((value) => results.push(value));
    expect(results).toEqual([]); // nothing decided yet

    granted.set(['USER_VIEW']);
    ready.next();
    expect(results).toEqual([true]);
  });

  it('redirects to the dashboard when the loaded permissions lack the required one', () => {
    const results: Array<boolean | UrlTree> = [];
    (run('ROLE_UPDATE') as Observable<boolean | UrlTree>).subscribe((value) => results.push(value));

    granted.set(['USER_VIEW']);
    ready.next();

    expect(results.length).toBe(1);
    expect(results[0] instanceof UrlTree).toBeTrue();
    expect(TestBed.inject(Router).serializeUrl(results[0] as UrlTree)).toBe('/dashboard');
  });
});
