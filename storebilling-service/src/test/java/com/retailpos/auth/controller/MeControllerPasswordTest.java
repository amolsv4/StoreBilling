package com.retailpos.auth.controller;

import com.retailpos.audit.service.AuditService;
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
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Standalone MVC test of the self-service password change. The caller holds no permission at all:
 * the endpoint needs only a signed-in user (SecurityConfig's {@code anyRequest().authenticated()}).
 */
@ExtendWith(MockitoExtension.class)
class MeControllerPasswordTest {

    private static final String CURRENT = "OldPassw0rd!";
    private static final String NEW = "NewPassw0rd!";

    @Mock
    private UserService userService;
    @Mock
    private AuditService auditService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(new MeController(userService, auditService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
        UserPrincipal cashier = new UserPrincipal(7L, "cashier1", "hash", true, false, 100L, false, Set.of(5L),
                List.of(), List.of("CASHIER"));
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken(cashier, null, cashier.getAuthorities()));
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private String body(String current, String next) {
        return "{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\"}";
    }

    @Test
    void aUserWithNoPermissionsChangesTheirOwnPasswordAndItIsAudited() throws Exception {
        String response = mockMvc.perform(put("/api/v1/me/password")
                        .contentType(MediaType.APPLICATION_JSON).content(body(CURRENT, NEW)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Password changed."))
                .andReturn().getResponse().getContentAsString();

        assertThat(response).doesNotContain(CURRENT).doesNotContain(NEW);
        InOrder order = inOrder(userService, auditService);
        order.verify(userService).changeOwnPassword(7L, CURRENT, NEW);
        order.verify(auditService).recordPasswordChange(7L, "cashier1", "127.0.0.1");
    }

    @Test
    void theTargetIsAlwaysTheSignedInUserNeverAnIdFromTheRequest() throws Exception {
        mockMvc.perform(put("/api/v1/me/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\":1,\"id\":1,\"currentPassword\":\"" + CURRENT + "\",\"newPassword\":\"" + NEW + "\"}"))
                .andExpect(status().isOk());

        verify(userService).changeOwnPassword(7L, CURRENT, NEW);
    }

    @Test
    void aWrongCurrentPasswordIsA400NotA401AndTheRefusalIsAudited() throws Exception {
        doThrow(new BusinessException("The current password is incorrect.", UserService.CURRENT_PASSWORD_INCORRECT))
                .when(userService).changeOwnPassword(anyLong(), anyString(), anyString());

        mockMvc.perform(put("/api/v1/me/password")
                        .header("X-Forwarded-For", "203.0.113.9")
                        .contentType(MediaType.APPLICATION_JSON).content(body("guess-it-wrong", NEW)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("CURRENT_PASSWORD_INCORRECT"));

        verify(auditService).recordPasswordChangeRefused(7L, "cashier1", "203.0.113.9");
        verify(auditService, never()).recordPasswordChange(anyLong(), anyString(), anyString());
    }

    @Test
    void otherRuleViolationsAreA400WithoutAnyAuditEntry() throws Exception {
        doThrow(new BusinessException("The new password must be different from the current password.", "PASSWORD_UNCHANGED"))
                .when(userService).changeOwnPassword(anyLong(), anyString(), anyString());

        mockMvc.perform(put("/api/v1/me/password")
                        .contentType(MediaType.APPLICATION_JSON).content(body(CURRENT, NEW)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("PASSWORD_UNCHANGED"));

        verifyNoInteractions(auditService);
    }

    @Test
    void missingOrTooShortInputIsRejectedBeforeAnythingRuns() throws Exception {
        mockMvc.perform(put("/api/v1/me/password")
                        .contentType(MediaType.APPLICATION_JSON).content(body(CURRENT, "short")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"));
        mockMvc.perform(put("/api/v1/me/password")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"newPassword\":\"" + NEW + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_ERROR"));

        verifyNoInteractions(userService, auditService);
    }
}
