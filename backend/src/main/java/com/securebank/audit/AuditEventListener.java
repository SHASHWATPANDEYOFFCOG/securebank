package com.securebank.audit;

import com.securebank.entity.AuditLog;
import com.securebank.repository.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Writes audit events after the business transaction commits, so the log never records an action
 * that was rolled back. Events published outside a transaction (for example a failed login) are
 * written immediately ({@code fallbackExecution}).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class AuditEventListener {

    private final AuditLogRepository auditLogRepository;

    @TransactionalEventListener(fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onAuditEvent(AuditEvent event) {
        auditLogRepository.save(AuditLog.builder()
                .userEmail(event.userEmail())
                .action(event.action().name())
                .entityType(event.entityType())
                .entityId(event.entityId())
                .details(truncate(event.details()))
                .ipAddress(event.ipAddress())
                .timestamp(event.timestamp())
                .build());
        log.debug("Audit {} by {} on {}:{}", event.action(), event.userEmail(), event.entityType(), event.entityId());
    }

    private static String truncate(String value) {
        return value == null || value.length() <= 1000 ? value : value.substring(0, 1000);
    }
}
