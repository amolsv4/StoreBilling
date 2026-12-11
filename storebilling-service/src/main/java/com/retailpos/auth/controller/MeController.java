package com.retailpos.auth.controller;

import com.retailpos.audit.service.AuditService;
import com.retailpos.auth.dto.ChangePasswordRequest;
import com.retailpos.auth.dto.MeResponse;
import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.common.dto.ApiResponse;
import com.retailpos.common.exception.BusinessException;
import com.retailpos.common.util.ClientIpResolver;
import com.retailpos.user.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * "Who am I and what may I do". Deliberately NOT under {@code /api/v1/auth/**}, which is
 * {@code permitAll} in {@code SecurityConfig}; here {@code anyRequest().authenticated()} applies,
 * so an anonymous caller gets 401 before reaching this method. Needs no permission of its own -
 * every authenticated user may read their own authorization (a CASHIER holds no {@code ROLE_VIEW},
 * so the old "derive it from GET /roles" approach left them with no permissions at all) and change
 * their own password, which is protected by having to give the current one instead.
 */
@RestController
@RequestMapping("/api/v1/me")
public class MeController {

    private final UserService userService;
    private final AuditService auditService;

    public MeController(UserService userService, AuditService auditService) {
        this.userService = userService;
        this.auditService = auditService;
    }

    @GetMapping
    public ApiResponse<MeResponse> me(@AuthenticationPrincipal UserPrincipal principal) {
        return ApiResponse.success(toResponse(principal));
    }

    /**
     * Self-service password change. Audit entries are written outside the service's transaction
     * (AuditService runs in its own), so a success is only recorded once the change has committed and a
     * wrong current password is still recorded although the service call rolled back.
     */
    @PutMapping("/password")
    public ApiResponse<Void> changePassword(@Valid @RequestBody ChangePasswordRequest request,
                                            @AuthenticationPrincipal UserPrincipal principal,
                                            HttpServletRequest httpRequest) {
        String ipAddress = ClientIpResolver.resolve(httpRequest);
        try {
            userService.changeOwnPassword(principal.getId(), request.currentPassword(), request.newPassword());
        } catch (BusinessException ex) {
            if (UserService.CURRENT_PASSWORD_INCORRECT.equals(ex.getErrorCode())) {
                auditService.recordPasswordChangeRefused(principal.getId(), principal.getUsername(), ipAddress);
            }
            throw ex;
        }
        auditService.recordPasswordChange(principal.getId(), principal.getUsername(), ipAddress);
        return ApiResponse.success("Password changed.", null);
    }

    static MeResponse toResponse(UserPrincipal principal) {
        // Authorities hold both role authorities ("ROLE_" + roleCode) and bare permission codes. A
        // permission module can itself be named ROLE (ROLE_VIEW), so role authorities are removed by
        // exact match against the real role codes, not by prefix.
        Set<String> roleAuthorities = new HashSet<>();
        for (String roleCode : principal.getRoleCodes()) {
            roleAuthorities.add(UserPrincipal.roleAuthority(roleCode).getAuthority());
        }
        List<String> permissions = principal.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(authority -> !roleAuthorities.contains(authority))
                .distinct()
                .sorted()
                .toList();
        List<Long> storeAccess = principal.isAllStoreAccess() ? List.of() : principal.getStoreIds().stream().sorted().toList();
        return new MeResponse(principal.getId(), principal.getUsername(), List.copyOf(principal.getRoleCodes()),
                permissions, principal.getOrganizationId(), principal.isAllStoreAccess(), storeAccess);
    }
}
