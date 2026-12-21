package com.securebank.dto.admin;

import com.securebank.entity.enums.RiskLevel;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;

import java.math.BigDecimal;
import java.time.Instant;

public record AdminTransactionDto(
        Long id,
        String referenceId,
        TransactionType type,
        TransactionStatus status,
        BigDecimal amount,
        String fromAccount,
        String fromOwner,
        String toAccount,
        String toOwner,
        String description,
        Instant timestamp,
        RiskLevel riskLevel,
        Integer riskScore
) {
}
