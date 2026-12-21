package com.securebank.dto.security;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;

public record UnfreezeRequest(
        @NotBlank(message = "Enter your password to confirm it's really you") String password,
        @AssertTrue(message = "Please confirm you are no longer in contact with the suspected scammer") boolean confirm
) {
}
