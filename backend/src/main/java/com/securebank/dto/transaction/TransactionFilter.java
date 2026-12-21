package com.securebank.dto.transaction;

import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;

import java.math.BigDecimal;
import java.time.LocalDate;

public record TransactionFilter(
        LocalDate from,
        LocalDate to,
        TransactionType type,
        TransactionStatus status,
        BigDecimal minAmount,
        BigDecimal maxAmount,
        String search
) {
}
