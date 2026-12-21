package com.securebank.dto.security;

import com.securebank.dto.account.AccountDto;

import java.time.Instant;
import java.util.List;

public record SecurityStatusDto(
        boolean scamShieldEnabled,
        boolean panicFrozen,
        Instant panicFrozenAt,
        int totalAccounts,
        int activeAccounts,
        int frozenAccounts,
        List<AccountDto> accounts,
        Instant passwordChangedAt,
        long activeHolds,
        long pendingConfirmations,
        List<SecurityEventDto> recentLogins,
        List<String> warnings
) {
}
