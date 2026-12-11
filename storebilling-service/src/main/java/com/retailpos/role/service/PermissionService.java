package com.retailpos.role.service;

import com.retailpos.role.dto.PermissionResponse;

import java.util.List;

public interface PermissionService {

    /** The full permission catalog, ordered by module then code - the single source of truth for role editors. */
    List<PermissionResponse> list();
}
