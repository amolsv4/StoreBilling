package com.retailpos.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Body of {@code PUT /api/v1/users/{id}/password}: an administrator sets a new password for another
 * user. The upper bound is BCrypt's input limit; it is counted in characters here and re-checked in
 * bytes by the service, because one non-ASCII character can take several bytes.
 */
public record ResetPasswordRequest(
        @NotBlank @Size(min = 8, max = 72) String newPassword
) {

    /** The generated record toString would print the password if this object were ever logged. */
    @Override
    public String toString() {
        return "ResetPasswordRequest[newPassword=***]";
    }
}
