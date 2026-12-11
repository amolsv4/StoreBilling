package com.retailpos.user.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * No password field here: an administrator sets one through {@code PUT /users/{id}/password}
 * ({@link ResetPasswordRequest}); users change their own through {@code PUT /me/password}
 * ({@code ChangePasswordRequest}). This endpoint only manages profile/access/status fields.
 */
public record UpdateUserRequest(
        @NotBlank @Size(max = 100) String firstName,
        @NotBlank @Size(max = 100) String lastName,
        @Size(max = 30) String phone,
        Long organizationId,
        @NotNull Boolean allStoreAccess,
        @NotNull Boolean active,
        @NotNull Boolean accountLocked,
        List<Long> storeIds,
        List<String> roleCodes
) {
}
