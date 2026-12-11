import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, flushMicrotasks, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/** An unsigned JWT with the claims AuthService reads when restoring a session (the signature is never checked client-side). */
function fakeJwt(expiresInSeconds = 3600): string {
  const encode = (value: object): string => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${encode({ alg: 'none' })}.${encode({ sub: 'tester', userId: 7, roles: ['CASHIER'], exp, iat: exp - 60, jti: 'x' })}.sig`;
}

const ME = {
  success: true,
  data: { userId: 7, username: 'tester', roles: ['CASHIER'], permissions: ['SALES_CREATE', 'SALES_VIEW'], organizationId: 100, allStoreAccess: false, storeAccess: [5] }
};

describe('AuthService', () => {
  let http: HttpTestingController;

  const setup = (): AuthService => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  };

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('takes permissions from GET /me after login, not from the role catalogue', () => {
    const service = setup();
    service.login({ username: 'tester', password: 'x' }).subscribe();

    http.expectOne(`${environment.apiBaseUrl}/auth/login`).flush({
      success: true,
      data: { accessToken: fakeJwt(), tokenType: 'Bearer', expiresInMs: 1, userId: 7, username: 'tester', roles: ['CASHIER'], organizationId: 100, allStoreAccess: false, storeAccess: [5] }
    });
    http.expectOne(`${environment.apiBaseUrl}/me`).flush(ME);
    // A cashier has no ROLE_VIEW, so asking /roles would have failed and left them with no permissions.
    http.expectNone(`${environment.apiBaseUrl}/roles?page=0&size=200`);

    expect(service.hasPermission('SALES_CREATE')).toBeTrue();
    expect(service.hasPermission('USER_UPDATE')).toBeFalse();
    expect(service.currentUser()?.storeAccess).toEqual([5]);
    expect(service.currentUser()?.allStores).toBeFalse();
  });

  it('keeps the user signed in with no permissions if /me fails (and says so)', () => {
    const service = setup();
    const errors = spyOn(console, 'error');
    service.login({ username: 'tester', password: 'x' }).subscribe();

    http.expectOne(`${environment.apiBaseUrl}/auth/login`).flush({
      success: true,
      data: { accessToken: fakeJwt(), tokenType: 'Bearer', expiresInMs: 1, userId: 7, username: 'tester', roles: ['CASHIER'], organizationId: 100, allStoreAccess: false, storeAccess: [5] }
    });
    http.expectOne(`${environment.apiBaseUrl}/me`).flush({ success: false }, { status: 500, statusText: 'Server Error' });

    expect(service.hasPermission('SALES_CREATE')).toBeFalse();
    expect(service.currentUser()?.username).toBe('tester');
    expect(errors).toHaveBeenCalled();
  });

  it('restores a session after a refresh and exposes when its permissions are ready', fakeAsync(() => {
    localStorage.setItem('sb_access_token', fakeJwt());
    const service = setup();

    // The request is deferred to a microtask so it never runs inside the constructor (circular DI with interceptors).
    http.expectNone(`${environment.apiBaseUrl}/me`);
    flushMicrotasks();
    const request = http.expectOne(`${environment.apiBaseUrl}/me`);

    let ready = false;
    service.permissionsReady().subscribe(() => (ready = true));
    expect(ready).toBeFalse();

    request.flush(ME);
    expect(ready).toBeTrue();
    expect(service.hasPermission('SALES_VIEW')).toBeTrue();
  }));

  it('changes the signed-in users own password with PUT /me/password', () => {
    const service = setup();
    let result: unknown = 'not-called';
    service.changePassword({ currentPassword: 'OldPassw0rd!', newPassword: 'NewPassw0rd!' }).subscribe((value) => (result = value));

    const req = http.expectOne(`${environment.apiBaseUrl}/me/password`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ currentPassword: 'OldPassw0rd!', newPassword: 'NewPassw0rd!' });
    req.flush({ success: true, message: 'Password changed.' });

    expect(result).toBeUndefined();
  });

  it('has nothing to wait for when there is no session', () => {
    const service = setup();
    let ready = false;
    service.permissionsReady().subscribe(() => (ready = true));

    expect(ready).toBeTrue();
    expect(service.isAuthenticated()).toBeFalse();
  });
});
