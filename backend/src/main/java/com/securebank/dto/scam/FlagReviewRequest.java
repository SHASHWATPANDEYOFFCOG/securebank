package com.securebank.dto.scam;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record FlagReviewRequest(
        @NotNull(message = "Action is required") Action action,
        @Size(max = 500) String note
) {
    public enum Action { CONFIRM, DISMISS }
}
