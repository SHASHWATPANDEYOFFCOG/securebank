package com.securebank.dto.scamshield;

import com.securebank.dto.transfer.TriggeredRuleDto;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record RiskAssessmentSummaryDto(
        String referenceId,
        BigDecimal amount,
        String receiverAccount,
        String receiverName,
        int score,
        RiskLevel level,
        RiskDecision decision,
        List<TriggeredRuleDto> rules,
        Instant createdAt
) {
}
