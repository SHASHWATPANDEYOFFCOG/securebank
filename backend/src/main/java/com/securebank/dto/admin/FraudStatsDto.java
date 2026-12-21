package com.securebank.dto.admin;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record FraudStatsDto(
        long heldToday,
        long heldNow,
        long scamsPrevented,
        long scamsPreventedToday,
        BigDecimal amountProtected,
        long openFlags,
        long suspectedMules,
        long communityFlags,
        long assessedLast30Days,
        Map<String, Long> riskDistribution,
        List<RuleCountDto> topRules,
        List<DailyHoldCountDto> holdTrend,
        List<CategoryCountDto> reportsByCategory
) {
}
