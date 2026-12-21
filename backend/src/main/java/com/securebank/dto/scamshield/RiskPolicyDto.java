package com.securebank.dto.scamshield;

import java.util.List;

public record RiskPolicyDto(
        int mediumThreshold,
        int highThreshold,
        int coolingOffMinutes,
        List<FraudRuleInfoDto> rules
) {
}
