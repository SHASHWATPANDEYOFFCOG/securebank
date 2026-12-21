package com.securebank.dto.account;

import com.securebank.entity.enums.AccountType;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record OpenAccountRequest(
        @NotNull(message = "Account type is required") AccountType accountType,

        @DecimalMin(value = "0.00", message = "Opening deposit cannot be negative")
        @DecimalMax(value = "100000.00", message = "Opening deposit cannot exceed Rs. 1,00,000")
        @Digits(integer = 13, fraction = 2, message = "Amount can have at most 2 decimal places")
        BigDecimal initialDeposit
) {
}
