package com.securebank.dto.transaction;

import com.securebank.entity.enums.RiskLevel;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * A transaction seen from one customer's side. {@code direction} is CREDIT, DEBIT or INTERNAL
 * (between two of the customer's own accounts).
 */
public record TransactionDto(
        Long id,
        String referenceId,
        TransactionType type,
        TransactionStatus status,
        String direction,
        BigDecimal amount,
        String description,
        String counterpartyName,
        String counterpartyAccount,
        String fromAccount,
        String toAccount,
        Instant timestamp,
        RiskLevel riskLevel,
        Integer riskScore,
        String failureReason
) {
}
