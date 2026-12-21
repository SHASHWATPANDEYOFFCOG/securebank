package com.securebank.dto.transfer;

import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;

import java.time.Instant;
import java.util.List;

public record RiskAssessmentDto(
        int score,
        RiskLevel level,
        RiskDecision decision,
        List<TriggeredRuleDto> rules,
        Instant createdAt
) {
}
