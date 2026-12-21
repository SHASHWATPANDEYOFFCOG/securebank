package com.securebank.dto.scam;

import jakarta.validation.constraints.Size;

public record RejectHoldRequest(@Size(max = 255) String note) {
}
