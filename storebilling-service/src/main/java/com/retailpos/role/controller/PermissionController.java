package com.retailpos.role.controller;

import com.retailpos.common.dto.ApiResponse;
import com.retailpos.role.dto.PermissionResponse;
import com.retailpos.role.service.PermissionService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Read-only catalog of every permission code; permissions themselves are seeded, never created via the API. */
@RestController
@RequestMapping("/api/v1/permissions")
public class PermissionController {

    private final PermissionService permissionService;

    public PermissionController(PermissionService permissionService) {
        this.permissionService = permissionService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('ROLE_VIEW')")
    public ApiResponse<List<PermissionResponse>> list() {
        return ApiResponse.success(permissionService.list());
    }
}
