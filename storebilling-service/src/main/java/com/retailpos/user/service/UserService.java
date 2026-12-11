package com.retailpos.user.service;

import com.retailpos.user.dto.CreateUserRequest;
import com.retailpos.user.dto.UpdateUserRequest;
import com.retailpos.user.dto.UserResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface UserService {

    /** Error code of the BusinessException thrown when the current password given to a self-service change is wrong. */
    String CURRENT_PASSWORD_INCORRECT = "CURRENT_PASSWORD_INCORRECT";

    UserResponse create(CreateUserRequest request);

    UserResponse update(Long id, UpdateUserRequest request);

    /** Replaces the user's password hash; the caller has already been authorized (see PrivilegeGuard). */
    void resetPassword(Long id, String newPassword);

    /**
     * Self-service: replaces the user's own password after checking {@code currentPassword}. A wrong
     * current password is a BusinessException (HTTP 400, not 401: the UI treats 401 as an expired session).
     */
    void changeOwnPassword(Long userId, String currentPassword, String newPassword);

    UserResponse getById(Long id);

    Page<UserResponse> list(Pageable pageable);
}
