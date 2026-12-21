package com.securebank.dto.payee;

import com.securebank.entity.enums.AccountType;

public record PayeeLookupResponse(
        String accountNumber,
        String maskedAccountNumber,
        String maskedName,
        AccountType accountType,
        boolean ownAccount,
        boolean alreadySaved,
        boolean flagged,
        String warning
) {
}
