package com.securebank.dto.admin;

import com.securebank.entity.enums.Role;

import java.time.Instant;

public record AdminUserDto(Long id, String fullName, String email, Role role, boolean active, Instant createdAt,
                           int accountCount, Instant panicFrozenAt) {
}
