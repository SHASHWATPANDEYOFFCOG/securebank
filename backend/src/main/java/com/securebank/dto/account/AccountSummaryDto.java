package com.securebank.dto.account;

import com.securebank.dto.transaction.TransactionDto;

import java.math.BigDecimal;
import java.util.List;

public record AccountSummaryDto(
        BigDecimal totalBalance,
        BigDecimal totalReserved,
        int accountCount,
        BigDecimal moneyIn30d,
        BigDecimal moneyOut30d,
        long transactionCount30d,
        List<MonthlyFlowDto> monthlyFlow,
        List<TransactionDto> recentTransactions
) {
}
