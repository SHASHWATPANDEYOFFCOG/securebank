package com.securebank.dto.scamshield;

import java.math.BigDecimal;
import java.util.List;

public record ScamShieldSummaryDto(
        boolean enabled,
        long totalAssessed,
        long lowCount,
        long mediumCount,
        long highCount,
        long heldNow,
        long scamsPrevented,
        BigDecimal amountProtected,
        long flaggedReceiversEncountered,
        List<RiskAssessmentSummaryDto> recentAssessments
) {
}
