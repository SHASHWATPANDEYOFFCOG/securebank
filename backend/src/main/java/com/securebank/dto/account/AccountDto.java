package com.securebank.dto.account;

import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.AccountType;
import com.securebank.entity.enums.FreezeReason;

import java.math.BigDecimal;
import java.time.Instant;

public record AccountDto(
        Long id,
        String accountNumber,
        String maskedAccountNumber,
        AccountType accountType,
        BigDecimal balance,
        BigDecimal reservedBalance,
        String currency,
        AccountStatus status,
        FreezeReason freezeReason,
        Instant createdAt
) {
}
