package com.retailpos.user.controller;

import com.retailpos.audit.service.AuditService;
import com.retailpos.auth.PrivilegeGuard;
import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.user.dto.ResetPasswordRequest;
import com.retailpos.user.service.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

/**
 * Loads real method security around {@link UserController} to prove the reset endpoint's
 * {@code @PreAuthorize("hasAuthority('USER_UPDATE')")} is actually enforced (the standalone MVC test
 * in {@link UserControllerTest} does not apply it).
 */
@SpringJUnitConfig(UserControllerSecurityTest.Config.class)
class UserControllerSecurityTest {

    @Configuration
    @EnableMethodSecurity
    static class Config {
        @Bean
        UserService userService() {
            return Mockito.mock(UserService.class);
        }

        @Bean
        PrivilegeGuard privilegeGuard() {
            return Mockito.mock(PrivilegeGuard.class);
        }

        @Bean
        AuditService auditService() {
            return Mockito.mock(AuditService.class);
        }

        @Bean
        UserController userController(UserService userService, PrivilegeGuard privilegeGuard, AuditService auditService) {
            return new UserController(userService, privilegeGuard, auditService);
        }
    }

    @Autowired
    private UserController controller;
    @Autowired
    private UserService userService;
    @Autowired
    private PrivilegeGuard privilegeGuard;
    @Autowired
    private AuditService auditService;

    @BeforeEach
    void resetMocks() {
        Mockito.clearInvocations(userService, privilegeGuard, auditService);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private UserPrincipal signIn(String... permissions) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        for (String permission : permissions) {
            authorities.add(UserPrincipal.permissionAuthority(permission));
        }
        UserPrincipal principal = new UserPrincipal(2L, "operator", "hash", true, false, null, false, Set.of(),
                authorities, List.of("STORE_MANAGER"));
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, authorities));
        return principal;
    }

    @Test
    void aCallerWithoutUserUpdateCannotResetAPasswordEvenWithOtherUserPermissions() {
        UserPrincipal caller = signIn("USER_VIEW", "USER_CREATE");

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> controller.resetPassword(
                5L, new ResetPasswordRequest("NewPassw0rd!"), caller, new MockHttpServletRequest()));

        verifyNoInteractions(privilegeGuard, userService, auditService);
    }

    @Test
    void aCallerWithUserUpdateReachesTheGuardAndTheService() {
        UserPrincipal caller = signIn("USER_UPDATE");

        assertThatCode(() -> controller.resetPassword(
                5L, new ResetPasswordRequest("NewPassw0rd!"), caller, new MockHttpServletRequest()))
                .doesNotThrowAnyException();

        verify(privilegeGuard).assertCanResetPassword(caller, 5L);
        verify(userService).resetPassword(5L, "NewPassw0rd!");
    }
}
