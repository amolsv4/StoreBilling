import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { ChangePasswordDialogComponent } from './change-password-dialog.component';

describe('ChangePasswordDialogComponent', () => {
  let authService: jasmine.SpyObj<AuthService>;
  let dialogRef: jasmine.SpyObj<MatDialogRef<ChangePasswordDialogComponent, boolean>>;
  let snackBar: jasmine.SpyObj<MatSnackBar>;

  function create() {
    const fixture = TestBed.createComponent(ChangePasswordDialogComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['changePassword']);
    dialogRef = jasmine.createSpyObj<MatDialogRef<ChangePasswordDialogComponent, boolean>>('MatDialogRef', ['close']);
    snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    TestBed.configureTestingModule({
      imports: [ChangePasswordDialogComponent],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MatSnackBar, useValue: snackBar }
      ]
    });
  });

  it('needs the current password and a new one of 8 to 72 characters', () => {
    const component = create();
    expect(component.form.invalid).toBeTrue();

    component.form.setValue({ currentPassword: '', newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' });
    expect(component.form.controls.currentPassword.hasError('required')).toBeTrue();

    component.form.setValue({ currentPassword: 'OldPassw0rd!', newPassword: 'short', confirmPassword: 'short' });
    expect(component.form.controls.newPassword.hasError('minlength')).toBeTrue();

    const tooLong = 'a'.repeat(73);
    component.form.setValue({ currentPassword: 'OldPassw0rd!', newPassword: tooLong, confirmPassword: tooLong });
    expect(component.form.controls.newPassword.hasError('maxlength')).toBeTrue();
  });

  it('flags a confirmation that differs, also when the new password is edited afterwards', () => {
    const component = create();
    component.form.setValue({ currentPassword: 'OldPassw0rd!', newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' });
    expect(component.form.valid).toBeTrue();

    component.form.controls.newPassword.setValue('Different1!');
    expect(component.form.controls.confirmPassword.hasError('mismatch')).toBeTrue();
    expect(component.form.invalid).toBeTrue();
  });

  it('does not call the API while the form is invalid', () => {
    const component = create();
    component.form.setValue({ currentPassword: 'OldPassw0rd!', newPassword: 'NewPassw0rd!', confirmPassword: 'other' });

    component.submit();

    expect(authService.changePassword).not.toHaveBeenCalled();
  });

  it('sends the current and new password only, then closes and confirms without showing either', () => {
    authService.changePassword.and.returnValue(of(undefined));
    const component = create();
    component.form.setValue({ currentPassword: 'OldPassw0rd!', newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' });

    component.submit();

    expect(authService.changePassword).toHaveBeenCalledOnceWith({ currentPassword: 'OldPassw0rd!', newPassword: 'NewPassw0rd!' });
    expect(dialogRef.close).toHaveBeenCalledWith(true);
    const message = snackBar.open.calls.mostRecent().args[0];
    expect(message).not.toContain('OldPassw0rd!');
    expect(message).not.toContain('NewPassw0rd!');
  });

  it('stays open and re-enables the button when the server refuses (for example a wrong current password)', () => {
    authService.changePassword.and.returnValue(throwError(() => new Error('bad request')));
    const component = create();
    component.form.setValue({ currentPassword: 'wrong-one', newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' });

    component.submit();

    expect(component.submitting()).toBeFalse();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});
