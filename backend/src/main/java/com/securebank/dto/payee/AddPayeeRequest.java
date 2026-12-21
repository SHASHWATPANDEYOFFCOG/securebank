package com.securebank.dto.payee;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record AddPayeeRequest(
        @NotBlank(message = "Account number is required")
        @Pattern(regexp = "\\d{12}", message = "Account numbers have 12 digits")
        String accountNumber,

        @NotBlank(message = "Nickname is required")
        @Size(min = 2, max = 60, message = "Nickname must be between 2 and 60 characters")
        String nickname
) {
}
