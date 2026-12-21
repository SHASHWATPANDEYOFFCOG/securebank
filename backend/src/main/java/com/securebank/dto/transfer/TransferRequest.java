package com.securebank.dto.transfer;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record TransferRequest(
        @NotBlank(message = "Choose the account to send from")
        @Pattern(regexp = "\\d{12}", message = "Account numbers have 12 digits")
        String fromAccountNumber,

        @NotBlank(message = "Choose who to send money to")
        @Pattern(regexp = "\\d{12}", message = "Account numbers have 12 digits")
        String toAccountNumber,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "1.00", message = "Amount must be at least Rs. 1")
        @Digits(integer = 13, fraction = 2, message = "Amount can have at most 2 decimal places")
        BigDecimal amount,

        @Size(max = 140, message = "Description can be at most 140 characters")
        String description
) {
}
