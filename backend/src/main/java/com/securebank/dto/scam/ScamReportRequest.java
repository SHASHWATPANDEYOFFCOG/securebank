package com.securebank.dto.scam;

import com.securebank.entity.enums.ScamCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ScamReportRequest(
        @NotBlank(message = "Account number is required")
        @Pattern(regexp = "\\d{12}", message = "Account numbers have 12 digits")
        String accountNumber,

        @NotNull(message = "Choose a scam category")
        ScamCategory category,

        @NotBlank(message = "Please describe what happened")
        @Size(min = 20, max = 1000, message = "Description must be between 20 and 1000 characters")
        String description
) {
}
