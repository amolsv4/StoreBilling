import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { UserService } from './user.service';

describe('UserService', () => {
  let service: UserService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(UserService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('resets a password with PUT /users/{id}/password carrying only the new password', () => {
    let result: unknown = 'not-called';
    service.resetPassword(5, { newPassword: 'NewPassw0rd!' }).subscribe((value) => (result = value));

    const req = http.expectOne(`${environment.apiBaseUrl}/users/5/password`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ newPassword: 'NewPassw0rd!' });
    req.flush({ success: true, message: 'Password reset.' });

    expect(result).toBeUndefined();
  });
});
