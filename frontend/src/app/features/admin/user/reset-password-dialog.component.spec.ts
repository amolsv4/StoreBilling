import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, throwError } from 'rxjs';
import { AppUser } from '../../../core/models/user.model';
import { UserService } from '../../../core/services/user.service';
import { ResetPasswordDialogComponent } from './reset-password-dialog.component';

describe('ResetPasswordDialogComponent', () => {
  const user = { id: 7, username: 'cashier1' } as AppUser;
  let userService: jasmine.SpyObj<UserService>;
  let dialogRef: jasmine.SpyObj<MatDialogRef<ResetPasswordDialogComponent, boolean>>;
  let snackBar: jasmine.SpyObj<MatSnackBar>;

  function create() {
    const fixture = TestBed.createComponent(ResetPasswordDialogComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    userService = jasmine.createSpyObj<UserService>('UserService', ['resetPassword']);
    dialogRef = jasmine.createSpyObj<MatDialogRef<ResetPasswordDialogComponent, boolean>>('MatDialogRef', ['close']);
    snackBar = jasmine.createSpyObj<MatSnackBar>('MatSnackBar', ['open']);
    TestBed.configureTestingModule({
      imports: [ResetPasswordDialogComponent],
      providers: [
        { provide: UserService, useValue: userService },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MatSnackBar, useValue: snackBar },
        { provide: MAT_DIALOG_DATA, useValue: { user } }
      ]
    });
  });

  it('is invalid when empty, shorter than 8 characters, or longer than 72', () => {
    const component = create();
    expect(component.form.invalid).toBeTrue();

    component.form.setValue({ newPassword: 'short', confirmPassword: 'short' });
    expect(component.form.controls.newPassword.hasError('minlength')).toBeTrue();

    const tooLong = 'a'.repeat(73);
    component.form.setValue({ newPassword: tooLong, confirmPassword: tooLong });
    expect(component.form.controls.newPassword.hasError('maxlength')).toBeTrue();
  });

  it('flags a confirmation that differs, and re-checks it when the password is edited afterwards', () => {
    const component = create();
    component.form.setValue({ newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' });
    expect(component.form.valid).toBeTrue();

    component.form.controls.newPassword.setValue('Different1!');
    expect(component.form.controls.confirmPassword.hasError('mismatch')).toBeTrue();
    expect(component.form.invalid).toBeTrue();
  });

  it('does not call the API while the form is invalid', () => {
    const component = create();
    component.form.setValue({ newPassword: 'NewPassw0rd!', confirmPassword: 'other' });

    component.submit();

    expect(userService.resetPassword).not.toHaveBeenCalled();
  });

  it('sends only the new password for the chosen user, then closes and confirms without showing it', () => {
    userService.resetPassword.and.returnValue(of(undefined));
    const component = create();
    component.form.setValue({ newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' });

    component.submit();

    expect(userService.resetPassword).toHaveBeenCalledOnceWith(7, { newPassword: 'NewPassw0rd!' });
    expect(dialogRef.close).toHaveBeenCalledWith(true);
    expect(snackBar.open.calls.mostRecent().args[0]).toContain('cashier1');
    expect(snackBar.open.calls.mostRecent().args[0]).not.toContain('NewPassw0rd!');
  });

  it('stays open and re-enables the button when the server refuses the reset', () => {
    userService.resetPassword.and.returnValue(throwError(() => new Error('forbidden')));
    const component = create();
    component.form.setValue({ newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' });

    component.submit();

    expect(component.submitting()).toBeFalse();
    expect(dialogRef.close).not.toHaveBeenCalled();
  });
});
