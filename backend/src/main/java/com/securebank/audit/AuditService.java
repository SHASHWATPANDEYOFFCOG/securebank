package com.securebank.audit;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Clock;

/**
 * Thin facade over {@link ApplicationEventPublisher}. Business code says what happened in one line;
 * how and when it is stored is the listener's concern.
 */
@Service
@RequiredArgsConstructor
public class AuditService {

    private static final String SYSTEM = "system";

    private final ApplicationEventPublisher publisher;
    private final Clock clock;

    public void log(String userEmail, AuditAction action, String entityType, Object entityId, String details) {
        publisher.publishEvent(new AuditEvent(
                userEmail == null ? SYSTEM : userEmail,
                action,
                entityType,
                entityId == null ? null : String.valueOf(entityId),
                details,
                currentIp(),
                clock.instant()));
    }

    private String currentIp() {
        if (!(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) {
            return SYSTEM;
        }
        HttpServletRequest request = attributes.getRequest();
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
