package com.securebank.dto.transfer;

import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.RiskLevel;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record HeldTransferDto(
        Long id,
        String referenceId,
        BigDecimal amount,
        String fromAccount,
        String toAccount,
        String receiverName,
        String customerName,
        String customerEmail,
        String description,
        Instant heldAt,
        Instant holdUntil,
        HoldStatus status,
        int riskScore,
        RiskLevel riskLevel,
        List<TriggeredRuleDto> rules,
        Instant resolvedAt,
        String resolvedBy,
        String resolutionNote
) {
}
