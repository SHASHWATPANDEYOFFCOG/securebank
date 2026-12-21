package com.securebank.audit;

import java.time.Instant;

/** Published by business code; persisted by {@link AuditEventListener} once the surrounding transaction commits. */
public record AuditEvent(
        String userEmail,
        AuditAction action,
        String entityType,
        String entityId,
        String details,
        String ipAddress,
        Instant timestamp
) {
}
