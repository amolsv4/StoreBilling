package com.retailpos.auth.dto;

import java.util.List;

/**
 * The authenticated caller's own identity and effective authorization, read fresh from the
 * database on every request (see {@code UserPrincipal}). Lets a client show/hide UI from the
 * server's actual view of the user rather than re-deriving permissions itself.
 *
 * @param roles       role codes only (e.g. {@code CASHIER}), never permission codes
 * @param permissions effective permission codes the caller holds (union over all roles)
 * @param storeAccess assigned store ids; empty for an all-store-access user
 */
public record MeResponse(
        Long userId,
        String username,
        List<String> roles,
        List<String> permissions,
        Long organizationId,
        boolean allStoreAccess,
        List<Long> storeAccess
) {
}
