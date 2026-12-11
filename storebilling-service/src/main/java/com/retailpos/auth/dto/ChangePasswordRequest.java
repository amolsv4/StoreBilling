package com.retailpos.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Body of {@code PUT /api/v1/me/password}: a signed-in user replaces their own password and must
 * prove they know the current one. The upper bound on the new password is BCrypt's input limit,
 * counted in characters here and re-checked in bytes by the service.
 */
public record ChangePasswordRequest(
        @NotBlank @Size(max = 128) String currentPassword,
        @NotBlank @Size(min = 8, max = 72) String newPassword
) {

    /** The generated record toString would print both passwords if this object were ever logged. */
    @Override
    public String toString() {
        return "ChangePasswordRequest[currentPassword=***, newPassword=***]";
    }
}
