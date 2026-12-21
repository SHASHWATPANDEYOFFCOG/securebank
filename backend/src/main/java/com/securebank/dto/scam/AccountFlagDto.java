package com.securebank.dto.scam;

import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;

import java.time.Instant;

public record AccountFlagDto(
        Long id,
        String maskedAccountNumber,
        Long accountId,
        String maskedHolderName,
        FlagType flagType,
        int reportCount,
        String reason,
        Instant flaggedAt,
        String reviewedBy,
        Instant reviewedAt,
        String reviewNote,
        FlagStatus status
) {
}
