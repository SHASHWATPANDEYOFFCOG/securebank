package com.securebank.dto.scam;

import com.securebank.entity.enums.ScamCategory;

import java.time.Instant;

public record ScamReportDto(
        Long id,
        String reference,
        String reportedAccount,
        ScamCategory category,
        String description,
        Instant createdAt,
        String reporterName,
        String reporterEmail
) {
}
