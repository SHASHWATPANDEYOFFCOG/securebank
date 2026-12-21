package com.securebank.dto.admin;

import java.math.BigDecimal;

public record AdminOverviewDto(
        long totalUsers,
        long totalCustomers,
        long totalAccounts,
        long activeAccounts,
        long frozenAccounts,
        BigDecimal totalDeposits,
        long transactionsToday,
        long openFlags,
        long heldNow
) {
}
