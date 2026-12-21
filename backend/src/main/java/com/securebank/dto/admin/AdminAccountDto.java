package com.securebank.dto.admin;

import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.AccountType;
import com.securebank.entity.enums.FreezeReason;

import java.math.BigDecimal;
import java.time.Instant;

public record AdminAccountDto(
        Long id,
        String accountNumber,
        AccountType accountType,
        BigDecimal balance,
        BigDecimal reservedBalance,
        AccountStatus status,
        FreezeReason freezeReason,
        String ownerName,
        String ownerEmail,
        Instant createdAt
) {
}
