package com.securebank.dto.auth;

import com.securebank.entity.enums.Role;

import java.time.Instant;

public record UserDto(Long id, String fullName, String email, Role role, Instant createdAt, boolean active) {
}
