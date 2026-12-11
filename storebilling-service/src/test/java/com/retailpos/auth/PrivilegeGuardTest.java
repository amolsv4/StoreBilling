package com.retailpos.auth;

import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.organization.entity.Organization;
import com.retailpos.role.dto.CreateRoleRequest;
import com.retailpos.role.dto.UpdateRoleRequest;
import com.retailpos.role.entity.Permission;
import com.retailpos.role.entity.Role;
import com.retailpos.role.entity.RolePermission;
import com.retailpos.role.entity.UserRole;
import com.retailpos.role.repository.RolePermissionRepository;
import com.retailpos.role.repository.RoleRepository;
import com.retailpos.role.repository.UserRoleRepository;
import com.retailpos.store.entity.Store;
import com.retailpos.terminal.repository.TerminalRepository;
import com.retailpos.user.dto.CreateUserRequest;
import com.retailpos.user.dto.UpdateUserRequest;
import com.retailpos.user.entity.User;
import com.retailpos.user.entity.UserStoreAccess;
import com.retailpos.user.repository.UserRepository;
import com.retailpos.user.repository.UserStoreAccessRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.GrantedAuthority;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

/**
 * The privilege-escalation rules for the user/role admin endpoints: {@code @PreAuthorize} alone
 * would let any {@code USER_UPDATE} holder promote themselves, so every grant is checked against
 * what the caller themselves holds.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class PrivilegeGuardTest {

    private static final long ORG = 100L;
    private static final long STORE_A = 5L;
    private static final long STORE_B = 7L;
    private static final long OTHER_STORE = 999L;

    @Mock
    private TerminalRepository terminalRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private UserRoleRepository userRoleRepository;
    @Mock
    private UserStoreAccessRepository userStoreAccessRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private RolePermissionRepository rolePermissionRepository;

    private PrivilegeGuard guard;

    /** A store manager scoped to stores A and B, holding a fixed permission set. */
    private UserPrincipal manager;
    private UserPrincipal superAdmin;

    @BeforeEach
    void setUp() {
        guard = new PrivilegeGuard(new AccessValidator(terminalRepository), userRepository, userRoleRepository,
                userStoreAccessRepository, roleRepository, rolePermissionRepository);
        manager = principal(10L, List.of("STORE_MANAGER"), ORG, false, Set.of(STORE_A, STORE_B),
                "USER_VIEW", "USER_UPDATE", "SALES_VIEW", "SALES_CREATE", "INVENTORY_VIEW");
        superAdmin = principal(1L, List.of("SUPER_ADMIN"), null, true, Set.of(), "USER_UPDATE", "ROLE_UPDATE");

        defineRole(1L, "SUPER_ADMIN", "SALES_VIEW", "USER_UPDATE", "ROLE_UPDATE", "ORGANIZATION_VIEW");
        defineRole(2L, "CASHIER", "SALES_VIEW", "SALES_CREATE");
        defineRole(3L, "ACCOUNTANT", "SALES_VIEW", "PAYMENT_VIEW");
    }

    // ------------------------------------------------------------ helpers

    private UserPrincipal principal(Long id, List<String> roleCodes, Long orgId, boolean allStores, Set<Long> storeIds,
                                    String... permissions) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        roleCodes.forEach(code -> authorities.add(UserPrincipal.roleAuthority(code)));
        for (String permission : permissions) {
            authorities.add(UserPrincipal.permissionAuthority(permission));
        }
        return new UserPrincipal(id, "user" + id, "hash", true, false, orgId, allStores, storeIds, authorities, roleCodes);
    }

    private void defineRole(Long id, String code, String... permissionCodes) {
        Role role = new Role();
        role.setId(id);
        role.setCode(code);
        when(roleRepository.findByCode(code)).thenReturn(Optional.of(role));
        when(roleRepository.findById(id)).thenReturn(Optional.of(role));
        List<RolePermission> rolePermissions = new ArrayList<>();
        for (String permissionCode : permissionCodes) {
            Permission permission = new Permission();
            permission.setCode(permissionCode);
            RolePermission rolePermission = new RolePermission();
            rolePermission.setRole(role);
            rolePermission.setPermission(permission);
            rolePermissions.add(rolePermission);
        }
        when(rolePermissionRepository.findAllByRoleIdIn(List.of(id))).thenReturn(rolePermissions);
    }

    private CreateUserRequest createRequest(Long orgId, boolean allStores, List<Long> storeIds, List<String> roleCodes) {
        return new CreateUserRequest("newuser", "new@example.test", "Passw0rd!x", "New", "User", null, orgId, allStores,
                storeIds, roleCodes);
    }

    private UpdateUserRequest updateRequest(Long orgId, boolean allStores, boolean active, boolean locked,
                                            List<Long> storeIds, List<String> roleCodes) {
        return new UpdateUserRequest("First", "Last", null, orgId, allStores, active, locked, storeIds, roleCodes);
    }

    /** Stubs the existing state of the target user so update checks can compare against it. */
    private void existingUser(Long id, Long orgId, boolean allStores, boolean active, boolean locked,
                              List<String> roleCodes, List<Long> storeIds) {
        User user = new User();
        user.setId(id);
        if (orgId != null) {
            Organization organization = new Organization();
            organization.setId(orgId);
            user.setOrganization(organization);
        }
        user.setAllStoreAccess(allStores);
        user.setActive(active);
        user.setAccountLocked(locked);
        when(userRepository.findById(id)).thenReturn(Optional.of(user));

        List<UserRole> userRoles = new ArrayList<>();
        for (String code : roleCodes) {
            Role role = new Role();
            role.setCode(code);
            UserRole userRole = new UserRole();
            userRole.setRole(role);
            userRoles.add(userRole);
        }
        when(userRoleRepository.findAllByUserId(id)).thenReturn(userRoles);

        List<UserStoreAccess> accesses = new ArrayList<>();
        for (Long storeId : storeIds) {
            Store store = new Store();
            store.setId(storeId);
            UserStoreAccess access = new UserStoreAccess();
            access.setStore(store);
            accesses.add(access);
        }
        when(userStoreAccessRepository.findAllByUserId(id)).thenReturn(accesses);
    }

    // ------------------------------------------------------- create user

    @Test
    void managerCannotCreateAUserWithTheSuperAdminRole() {
        CreateUserRequest request = createRequest(ORG, false, List.of(STORE_A), List.of("SUPER_ADMIN"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanCreateUser(manager, request));
    }

    @Test
    void managerCanCreateAUserWithARoleWhosePermissionsTheyAllHold() {
        CreateUserRequest request = createRequest(ORG, false, List.of(STORE_A), List.of("CASHIER"));

        assertThatCode(() -> guard.assertCanCreateUser(manager, request)).doesNotThrowAnyException();
    }

    @Test
    void managerCannotAssignARoleThatGrantsPermissionsTheyLack() {
        // ACCOUNTANT includes PAYMENT_VIEW, which the manager does not hold.
        CreateUserRequest request = createRequest(ORG, false, List.of(STORE_A), List.of("ACCOUNTANT"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanCreateUser(manager, request));
    }

    @Test
    void superAdminMayAssignAnyRole() {
        CreateUserRequest request = createRequest(ORG, true, List.of(), List.of("SUPER_ADMIN", "ACCOUNTANT"));

        assertThatCode(() -> guard.assertCanCreateUser(superAdmin, request)).doesNotThrowAnyException();
    }

    @Test
    void managerCannotGrantAllStoreAccess() {
        CreateUserRequest request = createRequest(ORG, true, List.of(), List.of("CASHIER"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanCreateUser(manager, request));
    }

    @Test
    void managerCannotAssignAStoreOutsideTheirOwnScope() {
        CreateUserRequest request = createRequest(ORG, false, List.of(STORE_A, OTHER_STORE), List.of("CASHIER"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanCreateUser(manager, request));
    }

    @Test
    void managerCannotCreateAUserInAnotherOrganization() {
        CreateUserRequest request = createRequest(ORG + 1, false, List.of(STORE_A), List.of("CASHIER"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanCreateUser(manager, request));
    }

    // ------------------------------------------------------- update user

    @Test
    void managerCannotEditAUserWhoHoldsTheSuperAdminRole() {
        existingUser(50L, ORG, false, true, false, List.of("SUPER_ADMIN"), List.of(STORE_A));
        UpdateUserRequest request = updateRequest(ORG, false, false, false, List.of(STORE_A), List.of("SUPER_ADMIN"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanUpdateUser(manager, 50L, request));
    }

    @Test
    void managerCannotEditAUserWithAllStoreAccess() {
        existingUser(51L, ORG, true, true, false, List.of("CASHIER"), List.of());
        UpdateUserRequest request = updateRequest(ORG, true, false, false, List.of(), List.of("CASHIER"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanUpdateUser(manager, 51L, request));
    }

    @Test
    void managerCannotEditAUserAssignedToAStoreTheyCannotAccess() {
        existingUser(52L, ORG, false, true, false, List.of("CASHIER"), List.of(STORE_A, OTHER_STORE));
        UpdateUserRequest request = updateRequest(ORG, false, true, false, List.of(STORE_A), List.of("CASHIER"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanUpdateUser(manager, 52L, request));
    }

    @Test
    void managerCanEditACashierInTheirOwnStores() {
        existingUser(53L, ORG, false, true, false, List.of("CASHIER"), List.of(STORE_A));
        UpdateUserRequest request = updateRequest(ORG, false, true, false, List.of(STORE_A, STORE_B), List.of("CASHIER"));

        assertThatCode(() -> guard.assertCanUpdateUser(manager, 53L, request)).doesNotThrowAnyException();
    }

    @Test
    void managerCannotPromoteACashierToARoleTheyThemselvesCannotGrant() {
        existingUser(54L, ORG, false, true, false, List.of("CASHIER"), List.of(STORE_A));
        UpdateUserRequest request = updateRequest(ORG, false, true, false, List.of(STORE_A), List.of("SUPER_ADMIN"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanUpdateUser(manager, 54L, request));
    }

    @Test
    void managerCannotPromoteThemselvesToSuperAdmin() {
        existingUser(10L, ORG, false, true, false, List.of("STORE_MANAGER"), List.of(STORE_A, STORE_B));
        UpdateUserRequest request = updateRequest(ORG, true, true, false, List.of(), List.of("SUPER_ADMIN"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanUpdateUser(manager, 10L, request));
    }

    @Test
    void userMayEditTheirOwnProfileWhenPrivilegesAreUnchanged() {
        existingUser(10L, ORG, false, true, false, List.of("STORE_MANAGER"), List.of(STORE_A, STORE_B));
        UpdateUserRequest request = updateRequest(ORG, false, true, false, List.of(STORE_A, STORE_B), List.of("STORE_MANAGER"));

        assertThatCode(() -> guard.assertCanUpdateUser(manager, 10L, request)).doesNotThrowAnyException();
    }

    @Test
    void userCannotDeactivateOrLockTheirOwnAccount() {
        existingUser(10L, ORG, false, true, false, List.of("STORE_MANAGER"), List.of(STORE_A, STORE_B));

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanUpdateUser(manager, 10L,
                updateRequest(ORG, false, false, false, List.of(STORE_A, STORE_B), List.of("STORE_MANAGER"))));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanUpdateUser(manager, 10L,
                updateRequest(ORG, false, true, true, List.of(STORE_A, STORE_B), List.of("STORE_MANAGER"))));
    }

    @Test
    void superAdminCannotChangeTheirOwnRolesEither() {
        existingUser(1L, null, true, true, false, List.of("SUPER_ADMIN"), List.of());
        UpdateUserRequest request = updateRequest(null, true, true, false, List.of(), List.of("CASHIER"));

        assertThatExceptionOfType(AccessDeniedException.class)
                .isThrownBy(() -> guard.assertCanUpdateUser(superAdmin, 1L, request));
    }

    @Test
    void anUpdateWithNullRoleCodesLeavesRolesUnchangedAndIsAllowedOnSelf() {
        existingUser(10L, ORG, false, true, false, List.of("STORE_MANAGER"), List.of(STORE_A, STORE_B));
        UpdateUserRequest request = updateRequest(ORG, false, true, false, null, null);

        assertThatCode(() -> guard.assertCanUpdateUser(manager, 10L, request)).doesNotThrowAnyException();
    }

    // ---------------------------------------------------- reset password

    @Test
    void managerCanResetTheirCashiersPasswordInTheirOwnOrganizationAndStores() {
        existingUser(60L, ORG, false, true, false, List.of("CASHIER"), List.of(STORE_A));

        assertThatCode(() -> guard.assertCanResetPassword(manager, 60L)).doesNotThrowAnyException();
    }

    @Test
    void nobodyMayResetTheirOwnPasswordThroughTheAdminReset() {
        existingUser(10L, ORG, false, true, false, List.of("STORE_MANAGER"), List.of(STORE_A, STORE_B));
        existingUser(1L, null, true, true, false, List.of("SUPER_ADMIN"), List.of());

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(manager, 10L));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(superAdmin, 1L));
    }

    @Test
    void managerCannotResetTheSuperAdminsPassword() {
        existingUser(61L, null, true, true, false, List.of("SUPER_ADMIN"), List.of());

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(manager, 61L));
    }

    @Test
    void managerCannotResetThePasswordOfAUserWhoseRoleGrantsPermissionsTheyLack() {
        existingUser(62L, ORG, false, true, false, List.of("ACCOUNTANT"), List.of(STORE_A));

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(manager, 62L));
    }

    @Test
    void managerCannotResetThePasswordOfAUserWithAllStoreAccess() {
        existingUser(63L, ORG, true, true, false, List.of("CASHIER"), List.of());

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(manager, 63L));
    }

    @Test
    void managerCannotResetThePasswordOfAUserAssignedToAStoreTheyCannotAccess() {
        existingUser(64L, ORG, false, true, false, List.of("CASHIER"), List.of(STORE_A, OTHER_STORE));

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(manager, 64L));
    }

    @Test
    void managerCannotResetThePasswordOfAUserInAnotherOrganizationOrWithNone() {
        existingUser(65L, ORG + 1, false, true, false, List.of("CASHIER"), List.of(STORE_A));
        existingUser(66L, null, false, true, false, List.of("CASHIER"), List.of(STORE_A));

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(manager, 65L));
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanResetPassword(manager, 66L));
    }

    @Test
    void superAdminCanResetAnotherUsersPasswordIncludingAnotherSuperAdmin() {
        existingUser(67L, ORG, false, true, false, List.of("CASHIER"), List.of(STORE_A));
        existingUser(68L, null, true, true, false, List.of("SUPER_ADMIN"), List.of());

        assertThatCode(() -> guard.assertCanResetPassword(superAdmin, 67L)).doesNotThrowAnyException();
        assertThatCode(() -> guard.assertCanResetPassword(superAdmin, 68L)).doesNotThrowAnyException();
    }

    @Test
    void resetPasswordForAnUnknownUserIsA404() {
        assertThatExceptionOfType(com.retailpos.common.exception.ResourceNotFoundException.class)
                .isThrownBy(() -> guard.assertCanResetPassword(manager, 404L));
    }

    // -------------------------------------------------------------- roles

    @Test
    void managerCannotCreateARoleWithPermissionsTheyLack() {
        CreateRoleRequest request = new CreateRoleRequest("BACKDOOR", "Backdoor", null, List.of("SALES_VIEW", "ROLE_UPDATE"));

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanCreateRole(manager, request));
    }

    @Test
    void managerMayCreateARoleBuiltOnlyFromPermissionsTheyHold() {
        CreateRoleRequest request = new CreateRoleRequest("COUNTER", "Counter", null, List.of("SALES_VIEW", "SALES_CREATE"));

        assertThatCode(() -> guard.assertCanCreateRole(manager, request)).doesNotThrowAnyException();
    }

    @Test
    void onlyASuperAdminMayCreateTheSuperAdminRole() {
        CreateRoleRequest request = new CreateRoleRequest("super_admin", "Fake", null, List.of());

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanCreateRole(manager, request));
        assertThatCode(() -> guard.assertCanCreateRole(superAdmin, request)).doesNotThrowAnyException();
    }

    @Test
    void nonSuperAdminCannotEditTheSuperAdminRole() {
        UpdateRoleRequest request = new UpdateRoleRequest("Super", null, List.of("SALES_VIEW"));

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanUpdateRole(manager, 1L, request));
    }

    @Test
    void managerCannotEditARoleThatGrantsPermissionsTheyLack() {
        UpdateRoleRequest request = new UpdateRoleRequest("Accountant", null, List.of("SALES_VIEW"));

        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanUpdateRole(manager, 3L, request));
    }

    @Test
    void managerMayAddOnlyPermissionsTheyHoldToARoleTheyCanFullyGrant() {
        assertThatCode(() -> guard.assertCanUpdateRole(manager, 2L,
                new UpdateRoleRequest("Cashier", null, List.of("SALES_VIEW", "SALES_CREATE", "INVENTORY_VIEW"))))
                .doesNotThrowAnyException();
        assertThatExceptionOfType(AccessDeniedException.class).isThrownBy(() -> guard.assertCanUpdateRole(manager, 2L,
                new UpdateRoleRequest("Cashier", null, List.of("SALES_VIEW", "USER_CREATE"))));
    }

    @Test
    void roleLookupForUnknownIdsIsLeftToTheServiceAsA404() {
        when(roleRepository.findById(anyLong())).thenReturn(Optional.empty());

        assertThatExceptionOfType(com.retailpos.common.exception.ResourceNotFoundException.class)
                .isThrownBy(() -> guard.assertCanUpdateRole(manager, 404L, new UpdateRoleRequest("x", null, List.of())));
    }
}
