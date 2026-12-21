package com.securebank.dto.security;

import java.time.Instant;

public record SecurityEventDto(Long id, String action, String details, String ipAddress, Instant timestamp) {
}
