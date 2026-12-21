package com.securebank.dto.security;

import java.time.Instant;

public record PanicFreezeResponse(
        int frozenAccounts,
        int cancelledHolds,
        int cancelledPending,
        Instant activatedAt,
        String helpline,
        String reportingUrl,
        String message
) {
}
