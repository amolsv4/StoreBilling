package com.retailpos.user.controller;

import com.retailpos.audit.service.AuditService;
import com.retailpos.auth.PrivilegeGuard;
import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.common.dto.ApiResponse;
import com.retailpos.common.util.ClientIpResolver;
import com.retailpos.user.dto.CreateUserRequest;
import com.retailpos.user.dto.ResetPasswordRequest;
import com.retailpos.user.dto.UpdateUserRequest;
import com.retailpos.user.dto.UserResponse;
import com.retailpos.user.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** No DELETE endpoint - soft delete only, via {@code PUT} with {@code active=false}. */
@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserService userService;
    private final PrivilegeGuard privilegeGuard;
    private final AuditService auditService;

    public UserController(UserService userService, PrivilegeGuard privilegeGuard, AuditService auditService) {
        this.userService = userService;
        this.privilegeGuard = privilegeGuard;
        this.auditService = auditService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('USER_VIEW')")
    public ApiResponse<Page<UserResponse>> list(Pageable pageable) {
        return ApiResponse.success(userService.list(pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_VIEW')")
    public ApiResponse<UserResponse> getById(@PathVariable Long id) {
        return ApiResponse.success(userService.getById(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('USER_CREATE')")
    public ApiResponse<UserResponse> create(@Valid @RequestBody CreateUserRequest request,
                                            @AuthenticationPrincipal UserPrincipal principal) {
        privilegeGuard.assertCanCreateUser(principal, request);
        return ApiResponse.success("User created.", userService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('USER_UPDATE')")
    public ApiResponse<UserResponse> update(@PathVariable Long id, @Valid @RequestBody UpdateUserRequest request,
                                            @AuthenticationPrincipal UserPrincipal principal) {
        privilegeGuard.assertCanUpdateUser(principal, id, request);
        return ApiResponse.success("User updated.", userService.update(id, request));
    }

    /**
     * Admin reset of another user's password. The audit entry is written after the service call has
     * committed (AuditService runs in its own transaction), so it never records a reset that rolled back.
     */
    @PutMapping("/{id}/password")
    @PreAuthorize("hasAuthority('USER_UPDATE')")
    public ApiResponse<Void> resetPassword(@PathVariable Long id, @Valid @RequestBody ResetPasswordRequest request,
                                           @AuthenticationPrincipal UserPrincipal principal,
                                           HttpServletRequest httpRequest) {
        privilegeGuard.assertCanResetPassword(principal, id);
        userService.resetPassword(id, request.newPassword());
        auditService.recordPasswordReset(id, principal.getUsername(), ClientIpResolver.resolve(httpRequest));
        return ApiResponse.success("Password reset.", null);
    }
}
