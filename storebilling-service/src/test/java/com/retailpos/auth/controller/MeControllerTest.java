package com.retailpos.auth.controller;

import com.retailpos.auth.dto.MeResponse;
import com.retailpos.auth.userdetails.UserPrincipal;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class MeControllerTest {

    private UserPrincipal principal(boolean allStores, Set<Long> storeIds, List<String> roleCodes, String... permissions) {
        List<GrantedAuthority> authorities = new java.util.ArrayList<>();
        roleCodes.forEach(code -> authorities.add(UserPrincipal.roleAuthority(code)));
        for (String permission : permissions) {
            authorities.add(UserPrincipal.permissionAuthority(permission));
        }
        return new UserPrincipal(7L, "cashier1", "hash", true, false, 100L, allStores, storeIds, authorities, roleCodes);
    }

    @Test
    void separatesRoleCodesFromPermissionCodes() {
        UserPrincipal cashier = principal(false, Set.of(5L), List.of("CASHIER"), "SALES_VIEW", "SALES_CREATE");

        MeResponse me = MeController.toResponse(cashier);

        assertThat(me.roles()).containsExactly("CASHIER");
        assertThat(me.permissions()).containsExactly("SALES_CREATE", "SALES_VIEW");
        assertThat(me.permissions()).doesNotContain("ROLE_CASHIER");
    }

    @Test
    void keepsPermissionCodesThatHappenToStartWithRoleUnderscore() {
        // ROLE_VIEW is a real permission (the ROLE module), not a role authority.
        UserPrincipal admin = principal(true, Set.of(), List.of("SUPER_ADMIN"), "ROLE_VIEW", "USER_VIEW");

        MeResponse me = MeController.toResponse(admin);

        assertThat(me.roles()).containsExactly("SUPER_ADMIN");
        assertThat(me.permissions()).containsExactly("ROLE_VIEW", "USER_VIEW");
    }

    @Test
    void reportsAnEmptyStoreListForAnAllStoreUserAndSortedStoresOtherwise() {
        assertThat(MeController.toResponse(principal(true, Set.of(9L), List.of("ADMIN"))).storeAccess()).isEmpty();
        assertThat(MeController.toResponse(principal(false, Set.of(9L, 3L), List.of("CASHIER"))).storeAccess())
                .containsExactly(3L, 9L);
    }

    @Test
    void exposesIdentityFields() {
        MeResponse me = MeController.toResponse(principal(false, Set.of(), List.of("CASHIER")));

        assertThat(me.userId()).isEqualTo(7L);
        assertThat(me.username()).isEqualTo("cashier1");
        assertThat(me.organizationId()).isEqualTo(100L);
        assertThat(me.allStoreAccess()).isFalse();
    }
}
