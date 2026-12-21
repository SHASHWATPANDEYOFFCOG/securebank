package com.securebank.dto.transfer;

import com.securebank.entity.enums.TransactionStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record TransferResponse(
        TransferOutcome outcome,
        String referenceId,
        TransactionStatus status,
        BigDecimal amount,
        String fromAccount,
        String toAccount,
        String receiverName,
        String description,
        Instant timestamp,
        String message,
        RiskAssessmentDto risk,
        Instant holdUntil,
        Instant confirmBy,
        Integer coolingOffMinutes,
        List<String> safetyTips
) {
}
