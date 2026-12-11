import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { UserService } from '../../../core/services/user.service';
import { AppUser } from '../../../core/models/user.model';

export interface ResetPasswordDialogData {
  user: AppUser;
}

/** Marks the confirm field when it differs from the new password. */
function matchesNewPassword(control: AbstractControl): ValidationErrors | null {
  const newPassword = control.parent?.get('newPassword')?.value;
  return control.value === newPassword ? null : { mismatch: true };
}

/**
 * Admin sets a new password for another user (`PUT /users/{id}/password`). The admin chooses it and
 * therefore knows it; the user cannot be forced to change it at next login yet (no such flag exists).
 * The backend refuses the request for the admin's own account, so the opening screen hides the button there.
 */
@Component({
  selector: 'app-reset-password-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatDialogModule, MatInputModule, MatButtonModule],
  templateUrl: './reset-password-dialog.component.html'
})
export class ResetPasswordDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly userService = inject(UserService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialogRef = inject(MatDialogRef<ResetPasswordDialogComponent, boolean>);
  readonly data = inject(MAT_DIALOG_DATA) as ResetPasswordDialogData;

  readonly submitting = signal(false);

  readonly form = this.fb.nonNullable.group({
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
    confirmPassword: ['', [Validators.required, matchesNewPassword]]
  });

  constructor() {
    // The confirm field's validity depends on the other control, so re-check it when the password changes.
    this.form.controls.newPassword.valueChanges.subscribe(() => this.form.controls.confirmPassword.updateValueAndValidity());
  }

  submit(): void {
    if (this.form.invalid || this.submitting()) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);
    this.userService.resetPassword(this.data.user.id, { newPassword: this.form.getRawValue().newPassword }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.snackBar.open(`Password reset for "${this.data.user.username}".`, 'Dismiss', { duration: 4000 });
        this.dialogRef.close(true);
      },
      error: () => this.submitting.set(false)
    });
  }

  cancel(): void {
    this.dialogRef.close(false);
  }
}
