package com.retailpos.auth;

import com.retailpos.auth.userdetails.UserPrincipal;
import com.retailpos.common.exception.ResourceNotFoundException;
import com.retailpos.role.dto.CreateRoleRequest;
import com.retailpos.role.dto.UpdateRoleRequest;
import com.retailpos.role.entity.Role;
import com.retailpos.role.entity.RolePermission;
import com.retailpos.role.repository.RolePermissionRepository;
import com.retailpos.role.repository.RoleRepository;
import com.retailpos.role.repository.UserRoleRepository;
import com.retailpos.user.dto.CreateUserRequest;
import com.retailpos.user.dto.UpdateUserRequest;
import com.retailpos.user.entity.User;
import com.retailpos.user.repository.UserRepository;
import com.retailpos.user.repository.UserStoreAccessRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Privilege-escalation checkpoint for the user and role admin endpoints. {@code @PreAuthorize}
 * only proves the caller may *use* an endpoint (e.g. {@code USER_UPDATE}); without this guard that
 * same permission would let a STORE_MANAGER set {@code roleCodes=[SUPER_ADMIN]} on themselves.
 *
 * <p>Rules (SUPER_ADMIN is exempt from all of them except the self-edit rule):
 * <ul>
 *   <li>a caller may only grant a role whose permissions they all hold themselves, and only a
 *       SUPER_ADMIN may grant or edit the SUPER_ADMIN role;</li>
 *   <li>a caller may only grant all-store access / store assignments within their own scope, and
 *       only manage users whose roles and stores they could themselves grant;</li>
 *   <li>a caller with an organization may only create/move users inside that organization;</li>
 *   <li>nobody may change their own roles, store access, active flag or locked flag, or reset their
 *       own password through the admin reset;</li>
 *   <li>a role's permission set may only be extended with permissions the caller holds.</li>
 * </ul>
 * Violations throw {@link AccessDeniedException}, which the global handler maps to 403. Like
 * {@link AccessValidator}, controllers call this before delegating to the service.
 */
@Component
public class PrivilegeGuard {

    static final String SUPER_ADMIN_ROLE = "SUPER_ADMIN";

    private final AccessValidator accessValidator;
    private final UserRepository userRepository;
    private final UserRoleRepository userRoleRepository;
    private final UserStoreAccessRepository userStoreAccessRepository;
    private final RoleRepository roleRepository;
    private final RolePermissionRepository rolePermissionRepository;

    public PrivilegeGuard(AccessValidator accessValidator, UserRepository userRepository,
                          UserRoleRepository userRoleRepository,
                          UserStoreAccessRepository userStoreAccessRepository,
                          RoleRepository roleRepository, RolePermissionRepository rolePermissionRepository) {
        this.accessValidator = accessValidator;
        this.userRepository = userRepository;
        this.userRoleRepository = userRoleRepository;
        this.userStoreAccessRepository = userStoreAccessRepository;
        this.roleRepository = roleRepository;
        this.rolePermissionRepository = rolePermissionRepository;
    }

    // ------------------------------------------------------------------ users

    public void assertCanCreateUser(UserPrincipal caller, CreateUserRequest request) {
        assertSameOrganization(caller, request.organizationId());
        assertCanGrantRoles(caller, request.roleCodes());
        assertCanGrantStoreAccess(caller, Boolean.TRUE.equals(request.allStoreAccess()), request.storeIds());
    }

    public void assertCanUpdateUser(UserPrincipal caller, Long targetUserId, UpdateUserRequest request) {
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> ResourceNotFoundException.forEntity("User", targetUserId));
        Set<String> currentRoles = currentRoleCodes(targetUserId);
        Set<Long> currentStores = currentStoreIds(targetUserId);

        if (Objects.equals(caller.getId(), targetUserId)) {
            assertSelfEditLeavesPrivilegesUnchanged(target, currentRoles, currentStores, request);
            return;
        }

        assertCanManage(caller, target, currentRoles, currentStores);
        assertSameOrganization(caller, request.organizationId());
        assertCanGrantRoles(caller, request.roleCodes());
        assertCanGrantStoreAccess(caller, request.allStoreAccess(), request.storeIds());
    }

    /**
     * Setting a password without knowing the old one hands over the account, so it needs the same
     * standing as editing the user ({@link #assertCanManage}) plus an organization match. Nobody may
     * do it to themselves: with only a session token (no current password) that would let a hijacked
     * session lock the real owner out.
     */
    public void assertCanResetPassword(UserPrincipal caller, Long targetUserId) {
        if (Objects.equals(caller.getId(), targetUserId)) {
            throw new AccessDeniedException(
                    "You cannot reset your own password here. Use Change password in the account menu.");
        }
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> ResourceNotFoundException.forEntity("User", targetUserId));
        assertCanManage(caller, target, currentRoleCodes(targetUserId), currentStoreIds(targetUserId));
        assertSameOrganization(caller, target.getOrganization() == null ? null : target.getOrganization().getId());
    }

    // ------------------------------------------------------------------ roles

    public void assertCanCreateRole(UserPrincipal caller, CreateRoleRequest request) {
        if (SUPER_ADMIN_ROLE.equalsIgnoreCase(request.code()) && !isSuperAdmin(caller)) {
            throw new AccessDeniedException("Only a super administrator may create the " + SUPER_ADMIN_ROLE + " role.");
        }
        assertCanGrantPermissions(caller, request.permissionCodes());
    }

    public void assertCanUpdateRole(UserPrincipal caller, Long roleId, UpdateRoleRequest request) {
        if (isSuperAdmin(caller)) {
            return;
        }
        Role role = roleRepository.findById(roleId)
                .orElseThrow(() -> ResourceNotFoundException.forEntity("Role", roleId));
        if (SUPER_ADMIN_ROLE.equals(role.getCode()) || !holdsAll(caller, permissionCodesOf(roleId))) {
            throw new AccessDeniedException("You cannot modify role '" + role.getCode()
                    + "' because it grants permissions you do not hold.");
        }
        assertCanGrantPermissions(caller, request.permissionCodes());
    }

    // ------------------------------------------------------------- primitives

    /** A caller may only hand out permissions they hold themselves. {@code null} = "unchanged". */
    public void assertCanGrantPermissions(UserPrincipal caller, Collection<String> permissionCodes) {
        if (permissionCodes == null || isSuperAdmin(caller)) {
            return;
        }
        Set<String> missing = permissionCodes.stream()
                .filter(code -> !holds(caller, code))
                .collect(Collectors.toCollection(java.util.TreeSet::new));
        if (!missing.isEmpty()) {
            throw new AccessDeniedException("You cannot grant permissions you do not hold: " + missing);
        }
    }

    /** {@code null} roleCodes means "leave the user's roles unchanged" (see UserServiceImpl). */
    public void assertCanGrantRoles(UserPrincipal caller, Collection<String> roleCodes) {
        if (roleCodes == null || isSuperAdmin(caller)) {
            return;
        }
        for (String roleCode : roleCodes) {
            assertCanGrantRole(caller, roleCode);
        }
    }

    public void assertCanGrantStoreAccess(UserPrincipal caller, boolean allStoreAccess, Collection<Long> storeIds) {
        if (accessValidator.hasUnrestrictedStoreAccess(caller)) {
            return;
        }
        if (allStoreAccess) {
            throw new AccessDeniedException("You cannot grant all-store access because you do not have it yourself.");
        }
        if (storeIds != null) {
            for (Long storeId : storeIds) {
                accessValidator.assertStoreAccess(caller, storeId);
            }
        }
    }

    // ---------------------------------------------------------------- private

    private void assertCanGrantRole(UserPrincipal caller, String roleCode) {
        if (SUPER_ADMIN_ROLE.equals(roleCode)) {
            throw new AccessDeniedException("Only a super administrator may assign the " + SUPER_ADMIN_ROLE + " role.");
        }
        // An unknown role code is left for the service to reject with a 404.
        Role role = roleRepository.findByCode(roleCode).orElse(null);
        if (role != null && !holdsAll(caller, permissionCodesOf(role.getId()))) {
            throw new AccessDeniedException("You cannot assign role '" + roleCode
                    + "' because it grants permissions you do not hold.");
        }
    }

    /** The caller must be able to grant everything the target currently has, or they may not touch the account. */
    private void assertCanManage(UserPrincipal caller, User target, Set<String> currentRoles, Set<Long> currentStores) {
        if (isSuperAdmin(caller)) {
            return;
        }
        for (String roleCode : currentRoles) {
            assertCanGrantRole(caller, roleCode);
        }
        if (target.isAllStoreAccess() && !accessValidator.hasUnrestrictedStoreAccess(caller)) {
            throw new AccessDeniedException("You cannot manage a user who has all-store access.");
        }
        for (Long storeId : currentStores) {
            accessValidator.assertStoreAccess(caller, storeId);
        }
    }

    private void assertSelfEditLeavesPrivilegesUnchanged(User target, Set<String> currentRoles,
                                                         Set<Long> currentStores, UpdateUserRequest request) {
        Long currentOrgId = target.getOrganization() == null ? null : target.getOrganization().getId();
        boolean unchanged =
                (request.roleCodes() == null || currentRoles.equals(new HashSet<>(request.roleCodes())))
                        && (request.storeIds() == null || currentStores.equals(new HashSet<>(request.storeIds())))
                        && request.allStoreAccess() == target.isAllStoreAccess()
                        && request.active() == target.isActive()
                        && request.accountLocked() == target.isAccountLocked()
                        && Objects.equals(request.organizationId(), currentOrgId);
        if (!unchanged) {
            throw new AccessDeniedException(
                    "You cannot change your own roles, store access, organization or account status.");
        }
    }

    private void assertSameOrganization(UserPrincipal caller, Long requestedOrganizationId) {
        if (isSuperAdmin(caller) || caller.getOrganizationId() == null) {
            return;
        }
        if (!caller.getOrganizationId().equals(requestedOrganizationId)) {
            throw new AccessDeniedException("You can only manage users in your own organization.");
        }
    }

    private boolean isSuperAdmin(UserPrincipal caller) {
        return caller.getRoleCodes() != null && caller.getRoleCodes().contains(SUPER_ADMIN_ROLE);
    }

    private boolean holds(UserPrincipal caller, String authority) {
        for (GrantedAuthority granted : caller.getAuthorities()) {
            if (authority.equals(granted.getAuthority())) {
                return true;
            }
        }
        return false;
    }

    private boolean holdsAll(UserPrincipal caller, Collection<String> permissionCodes) {
        return permissionCodes.stream().allMatch(code -> holds(caller, code));
    }

    private Set<String> permissionCodesOf(Long roleId) {
        return rolePermissionRepository.findAllByRoleIdIn(List.of(roleId)).stream()
                .map(RolePermission::getPermission)
                .map(permission -> permission.getCode())
                .collect(Collectors.toSet());
    }

    private Set<String> currentRoleCodes(Long userId) {
        return userRoleRepository.findAllByUserId(userId).stream()
                .map(userRole -> userRole.getRole().getCode())
                .collect(Collectors.toSet());
    }

    private Set<Long> currentStoreIds(Long userId) {
        return userStoreAccessRepository.findAllByUserId(userId).stream()
                .map(access -> access.getStore().getId())
                .collect(Collectors.toSet());
    }
}
