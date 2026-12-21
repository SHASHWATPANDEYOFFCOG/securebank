package com.securebank.dto.account;

import java.math.BigDecimal;

public record MonthlyFlowDto(String month, String label, BigDecimal moneyIn, BigDecimal moneyOut) {
}
