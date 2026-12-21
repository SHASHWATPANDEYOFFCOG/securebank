package com.securebank.fraud;

import com.securebank.entity.Account;
import com.securebank.entity.Payee;
import com.securebank.entity.User;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Everything a rule needs to judge one transfer, captured before any money moves.
 *
 * @param payee the sender's saved payee for the receiver, or {@code null} for a transfer between the sender's own accounts
 */
public record RiskContext(
        User user,
        Account fromAccount,
        Account toAccount,
        Payee payee,
        BigDecimal amount,
        Instant now
) {
    public boolean ownAccountTransfer() {
        return toAccount.getOwner().getId().equals(user.getId());
    }
}
