package com.retailpos.role.service;

import com.retailpos.role.dto.PermissionResponse;
import com.retailpos.role.entity.Permission;
import com.retailpos.role.mapper.RoleMapper;
import com.retailpos.role.repository.PermissionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

@Service
public class PermissionServiceImpl implements PermissionService {

    private final PermissionRepository permissionRepository;
    private final RoleMapper roleMapper;

    public PermissionServiceImpl(PermissionRepository permissionRepository, RoleMapper roleMapper) {
        this.permissionRepository = permissionRepository;
        this.roleMapper = roleMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public List<PermissionResponse> list() {
        List<Permission> permissions = permissionRepository.findAll().stream()
                .sorted(Comparator.comparing(Permission::getModule).thenComparing(Permission::getCode))
                .toList();
        return roleMapper.toPermissionResponses(permissions);
    }
}
