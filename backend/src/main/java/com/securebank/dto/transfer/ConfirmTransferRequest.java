package com.securebank.dto.transfer;

import jakarta.validation.constraints.AssertTrue;

public record ConfirmTransferRequest(
        @AssertTrue(message = "Please confirm that you know this person and the request did not come from a stranger")
        boolean acknowledged
) {
}
