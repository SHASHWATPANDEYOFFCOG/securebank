package com.securebank.dto.admin;

import java.time.Instant;

public record MuleDetectionResult(int candidatesChecked, int newFlags, Instant ranAt) {
}
