package com.securebank.dto.admin;

import java.time.Instant;

public record AuditLogDto(Long id, String userEmail, String action, String entityType, String entityId,
                          String details, String ipAddress, Instant timestamp) {
}
