package com.retailpos.user.controller;

import com.retailpos.audit.service.AuditService;
import com.retailpos.auth.PrivilegeGuard;
import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.common.exception.BusinessException;
import com.retailpos.common.exception.GlobalExceptionHandler;
import com.retailpos.user.service.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Standalone MVC test of the password-reset endpoint: JSON binding, request validation, error
 * mapping and the guard -> service -> audit order. {@code @PreAuthorize} is not applied in this
 * setup; the permission check itself is the single annotation on the method.
 */
@ExtendWith(MockitoExtension.class)
class UserControllerTest {

    private static final String PASSWORD = "NewPassw0rd!";

    @Mock
    private UserService userService;
    @Mock
    private PrivilegeGuard privilegeGuard;
    @Mock
    private AuditService auditService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new UserController(userService, privilegeGuard, auditService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
        UserPrincipal admin = new UserPrincipal(1L, "admin1", "hash", true, false, null, true, Set.of(),
                List.of(UserPrincipal.permissionAuthority("USER_UPDATE")), List.of("SUPER_ADMIN"));
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(admin, null, admin.getAuthorities()));
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private String body(String newPassword) {
        return "{\"newPassword\":\"" + newPassword + "\"}";
    }

    @Test
    void resetChecksTheGuardThenChangesThePasswordThenAuditsAndNeverEchoesThePassword() throws Exception {
        String response = mockMvc.perform(put("/api/v1/users/5/password")
                        .contentType(MediaType.APPLICATION_JSON).content(body(PASSWORD)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Password reset."))
                .andReturn().getResponse().getContentAsString();

        assertThat(response).doesNotContain(PASSWORD);
        InOrder order = inOrder(privilegeGuard, userService, auditService);
        order.verify(privilegeGuard).assertCanResetPassword(any(UserPrincipal.class), eq(5L));
        order.verify(userService).resetPassword(5L, PASSWORD);
        order.verify(auditService).recordPasswordReset(5L, "admin1", "127.0.0.1");
    }

    @Test
    void auditRecordsTheClientAddressFromTheForwardedHeader() throws Exception {
        mockMvc.perform(put("/api/v1/users/5/password")
                        .header("X-Forwarded-For", "203.0.113.9, 10.0.0.2")
                        .contentType(MediaType.APPLICATION_JSON).content(body(PASSWORD)))
                .andExpect(status().isOk());

        verify(auditService).recordPasswordReset(5L, "admin1", "203.0.113.9");
    }

    @Test
    void aTooShortOrMissingPasswordIsRejectedBeforeAnythingRuns() throws Exception {
        mockMvc.perform(put("/api/v1/users/5/password")
                        .contentType(MediaType.APPLICATION_JSON).content(body("short")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"));
        mockMvc.perform(put("/api/v1/users/5/password")
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"));

        verifyNoInteractions(privilegeGuard, userService, auditService);
    }

    @Test
    void whenTheGuardDeniesTheResetNothingIsChangedOrAudited() throws Exception {
        doThrow(new AccessDeniedException("You cannot manage a user who has all-store access."))
                .when(privilegeGuard).assertCanResetPassword(any(UserPrincipal.class), anyLong());

        mockMvc.perform(put("/api/v1/users/5/password")
                        .contentType(MediaType.APPLICATION_JSON).content(body(PASSWORD)))
                .andExpect(status().isForbidden());

        verifyNoInteractions(userService, auditService);
    }

    @Test
    void whenTheServiceRejectsThePasswordNoAuditEntryIsWritten() throws Exception {
        doThrow(new BusinessException("Password is too long", "PASSWORD_TOO_LONG"))
                .when(userService).resetPassword(anyLong(), anyString());

        mockMvc.perform(put("/api/v1/users/5/password")
                        .contentType(MediaType.APPLICATION_JSON).content(body(PASSWORD)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("PASSWORD_TOO_LONG"));

        verify(auditService, never()).recordPasswordReset(anyLong(), anyString(), anyString());
    }
}
