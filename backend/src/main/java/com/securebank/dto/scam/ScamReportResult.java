package com.securebank.dto.scam;

public record ScamReportResult(ScamReportDto report, boolean accountFlagged, String message) {
}
