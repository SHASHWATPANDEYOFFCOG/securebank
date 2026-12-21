package com.securebank.dto.transfer;

import java.math.BigDecimal;

public record TransferLimitsDto(BigDecimal dailyLimit, BigDecimal usedToday, BigDecimal remainingToday) {
}
