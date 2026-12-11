package com.retailpos.user.service;

import com.retailpos.auth.dto.ChangePasswordRequest;
import com.retailpos.common.exception.BusinessException;
import com.retailpos.common.exception.DuplicateResourceException;
import com.retailpos.common.exception.ResourceNotFoundException;
import com.retailpos.organization.repository.OrganizationRepository;
import com.retailpos.role.repository.RoleRepository;
import com.retailpos.role.repository.UserRoleRepository;
import com.retailpos.store.repository.StoreRepository;
import com.retailpos.user.dto.CreateUserRequest;
import com.retailpos.user.dto.ResetPasswordRequest;
import com.retailpos.user.entity.User;
import com.retailpos.user.mapper.UserMapper;
import com.retailpos.user.repository.UserRepository;
import com.retailpos.user.repository.UserStoreAccessRepository;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private OrganizationRepository organizationRepository;
    @Mock
    private StoreRepository storeRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private UserRoleRepository userRoleRepository;
    @Mock
    private UserStoreAccessRepository userStoreAccessRepository;
    @Mock
    private UserMapper userMapper;
    @Mock
    private PasswordEncoder passwordEncoder;

    private UserServiceImpl userService;

    @BeforeEach
    void setUp() {
        userService = new UserServiceImpl(userRepository, organizationRepository, storeRepository, roleRepository,
                userRoleRepository, userStoreAccessRepository, userMapper, passwordEncoder);
    }

    @Test
    void createRejectsDuplicateUsername() {
        when(userRepository.existsByUsername("jdoe")).thenReturn(true);
        CreateUserRequest request = new CreateUserRequest(
                "jdoe", "jdoe@example.com", "SuperSecret1!", "John", "Doe", null, null, false, null, null);

        assertThatExceptionOfType(DuplicateResourceException.class)
                .isThrownBy(() -> userService.create(request));

        verify(userRepository, never()).save(any());
    }

    @Test
    void createRejectsDuplicateEmailWhenUsernameIsFree() {
        when(userRepository.existsByUsername("jdoe")).thenReturn(false);
        when(userRepository.existsByEmail("jdoe@example.com")).thenReturn(true);
        CreateUserRequest request = new CreateUserRequest(
                "jdoe", "jdoe@example.com", "SuperSecret1!", "John", "Doe", null, null, false, null, null);

        assertThatExceptionOfType(DuplicateResourceException.class)
                .isThrownBy(() -> userService.create(request));

        verify(userRepository, never()).save(any());
    }

    @Test
    void createRequestValidationRejectsMissingRequiredFields() {
        try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
            Validator validator = factory.getValidator();
            CreateUserRequest invalid = new CreateUserRequest(
                    "", "not-an-email", "short", "", "", null, null, null, List.of(), List.of());

            Set<ConstraintViolation<CreateUserRequest>> violations = validator.validate(invalid);

            assertThat(violations).isNotEmpty();
            assertThat(violations)
                    .extracting(v -> v.getPropertyPath().toString())
                    .contains("username", "email", "password", "firstName", "lastName", "allStoreAccess");
        }
    }

    // ---------------------------------------------------------- reset password

    @Test
    void resetPasswordStoresOnlyTheEncodedHash() {
        User user = new User();
        user.setId(5L);
        user.setPasswordHash("old-hash");
        when(userRepository.findById(5L)).thenReturn(Optional.of(user));
        when(passwordEncoder.encode("NewPassw0rd!")).thenReturn("new-hash");

        userService.resetPassword(5L, "NewPassw0rd!");

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("new-hash");
    }

    @Test
    void resetPasswordForAnUnknownUserIsNotFoundAndEncodesNothing() {
        when(userRepository.findById(404L)).thenReturn(Optional.empty());

        assertThatExceptionOfType(ResourceNotFoundException.class)
                .isThrownBy(() -> userService.resetPassword(404L, "NewPassw0rd!"));

        verify(passwordEncoder, never()).encode(any());
        verify(userRepository, never()).save(any());
    }

    @Test
    void resetPasswordRejectsMoreThan72BytesEvenWhenItIsFewerThan72Characters() {
        // 37 two-byte characters = 74 bytes: short enough for @Size(max = 72), too long for BCrypt.
        String tooManyBytes = "é".repeat(37);

        assertThatExceptionOfType(BusinessException.class)
                .isThrownBy(() -> userService.resetPassword(5L, tooManyBytes))
                .satisfies(ex -> assertThat(ex.getErrorCode()).isEqualTo("PASSWORD_TOO_LONG"));

        verify(userRepository, never()).findById(any());
        verify(passwordEncoder, never()).encode(any());
        verify(userRepository, never()).save(any());
    }

    @Test
    void resetPasswordAccepts72Bytes() {
        User user = new User();
        user.setId(5L);
        when(userRepository.findById(5L)).thenReturn(Optional.of(user));
        when(passwordEncoder.encode(any())).thenReturn("new-hash");

        userService.resetPassword(5L, "a".repeat(72));

        verify(userRepository).save(user);
    }

    @Test
    void resetPasswordRequestValidationEnforcesLengthAndMasksItsToString() {
        try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
            Validator validator = factory.getValidator();

            assertThat(validator.validate(new ResetPasswordRequest(null))).isNotEmpty();
            assertThat(validator.validate(new ResetPasswordRequest("        "))).isNotEmpty();
            assertThat(validator.validate(new ResetPasswordRequest("short"))).isNotEmpty();
            assertThat(validator.validate(new ResetPasswordRequest("a".repeat(8)))).isEmpty();
            assertThat(validator.validate(new ResetPasswordRequest("a".repeat(72)))).isEmpty();
            assertThat(validator.validate(new ResetPasswordRequest("a".repeat(73)))).isNotEmpty();
        }
        assertThat(new ResetPasswordRequest("NewPassw0rd!").toString()).doesNotContain("NewPassw0rd!");
    }

    // ------------------------------------------------------ change own password

    private User userWithHash(Long id, String hash) {
        User user = new User();
        user.setId(id);
        user.setPasswordHash(hash);
        return user;
    }

    @Test
    void changeOwnPasswordChecksTheCurrentPasswordThenStoresOnlyTheNewHash() {
        User user = userWithHash(7L, "old-hash");
        when(userRepository.findById(7L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("OldPassw0rd!", "old-hash")).thenReturn(true);
        when(passwordEncoder.encode("NewPassw0rd!")).thenReturn("new-hash");

        userService.changeOwnPassword(7L, "OldPassw0rd!", "NewPassw0rd!");

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        assertThat(saved.getValue().getPasswordHash()).isEqualTo("new-hash");
    }

    @Test
    void changeOwnPasswordWithAWrongCurrentPasswordChangesNothing() {
        when(userRepository.findById(7L)).thenReturn(Optional.of(userWithHash(7L, "old-hash")));
        when(passwordEncoder.matches("guess", "old-hash")).thenReturn(false);

        assertThatExceptionOfType(BusinessException.class)
                .isThrownBy(() -> userService.changeOwnPassword(7L, "guess", "NewPassw0rd!"))
                .satisfies(ex -> assertThat(ex.getErrorCode()).isEqualTo(UserService.CURRENT_PASSWORD_INCORRECT));

        verify(passwordEncoder, never()).encode(any());
        verify(userRepository, never()).save(any());
    }

    @Test
    void changeOwnPasswordRejectsReusingTheCurrentPassword() {
        when(userRepository.findById(7L)).thenReturn(Optional.of(userWithHash(7L, "old-hash")));
        when(passwordEncoder.matches("SamePassw0rd!", "old-hash")).thenReturn(true);

        assertThatExceptionOfType(BusinessException.class)
                .isThrownBy(() -> userService.changeOwnPassword(7L, "SamePassw0rd!", "SamePassw0rd!"))
                .satisfies(ex -> assertThat(ex.getErrorCode()).isEqualTo("PASSWORD_UNCHANGED"));

        verify(userRepository, never()).save(any());
    }

    @Test
    void changeOwnPasswordRejectsMoreThan72BytesBeforeLookingAnythingUp() {
        String tooManyBytes = "é".repeat(37);

        assertThatExceptionOfType(BusinessException.class)
                .isThrownBy(() -> userService.changeOwnPassword(7L, "OldPassw0rd!", tooManyBytes))
                .satisfies(ex -> assertThat(ex.getErrorCode()).isEqualTo("PASSWORD_TOO_LONG"));

        verify(userRepository, never()).findById(any());
        verify(passwordEncoder, never()).matches(any(), any());
    }

    @Test
    void changeOwnPasswordForAnUnknownUserIsNotFound() {
        when(userRepository.findById(404L)).thenReturn(Optional.empty());

        assertThatExceptionOfType(ResourceNotFoundException.class)
                .isThrownBy(() -> userService.changeOwnPassword(404L, "OldPassw0rd!", "NewPassw0rd!"));

        verify(passwordEncoder, never()).matches(any(), any());
    }

    @Test
    void changePasswordRequestValidationAndToStringMaskBothPasswords() {
        try (ValidatorFactory factory = Validation.buildDefaultValidatorFactory()) {
            Validator validator = factory.getValidator();

            assertThat(validator.validate(new ChangePasswordRequest(null, "NewPassw0rd!"))).isNotEmpty();
            assertThat(validator.validate(new ChangePasswordRequest("   ", "NewPassw0rd!"))).isNotEmpty();
            assertThat(validator.validate(new ChangePasswordRequest("OldPassw0rd!", "short"))).isNotEmpty();
            assertThat(validator.validate(new ChangePasswordRequest("OldPassw0rd!", "a".repeat(73)))).isNotEmpty();
            assertThat(validator.validate(new ChangePasswordRequest("a".repeat(129), "NewPassw0rd!"))).isNotEmpty();
            assertThat(validator.validate(new ChangePasswordRequest("OldPassw0rd!", "NewPassw0rd!"))).isEmpty();
        }
        String text = new ChangePasswordRequest("OldPassw0rd!", "NewPassw0rd!").toString();
        assertThat(text).doesNotContain("OldPassw0rd!").doesNotContain("NewPassw0rd!");
    }
}
