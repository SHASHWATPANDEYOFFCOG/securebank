package com.securebank.dto.payee;

import java.time.Instant;

public record PayeeDto(
        Long id,
        String accountNumber,
        String maskedAccountNumber,
        String nickname,
        String maskedName,
        Instant addedAt,
        Instant firstTransferAt,
        boolean newPayee,
        boolean flagged
) {
}
