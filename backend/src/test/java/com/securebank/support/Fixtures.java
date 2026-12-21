package com.securebank.support;

import com.securebank.entity.Account;
import com.securebank.entity.Payee;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.AccountType;
import com.securebank.entity.enums.Role;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;

/** Small builders for unit tests. */
public final class Fixtures {

    public static final Instant NOW = Instant.parse("2026-06-15T06:30:00Z"); // 12:00 IST

    private Fixtures() {
    }

    public static User user(long id, String email) {
        return User.builder()
                .id(id)
                .fullName("User " + id)
                .email(email)
                .password("hash")
                .role(Role.CUSTOMER)
                .createdAt(NOW.minus(Duration.ofDays(365)))
                .timeZone("Asia/Kolkata")
                .build();
    }

    public static Account account(long id, String number, User owner, String balance) {
        return Account.builder()
                .id(id)
                .accountNumber(number)
                .accountType(AccountType.SAVINGS)
                .balance(new BigDecimal(balance))
                .reservedBalance(BigDecimal.ZERO)
                .status(AccountStatus.ACTIVE)
                .owner(owner)
                .createdAt(NOW.minus(Duration.ofDays(300)))
                .version(0L)
                .build();
    }

    /** A payee added long ago and already paid: Scam Shield treats it as established. */
    public static Payee establishedPayee(User owner, Account target) {
        return Payee.builder()
                .id(100L)
                .owner(owner)
                .payeeAccountNumber(target.getAccountNumber())
                .nickname("Known")
                .verifiedName(target.getOwner().getFullName())
                .addedAt(NOW.minus(Duration.ofDays(120)))
                .firstTransferAt(NOW.minus(Duration.ofDays(100)))
                .build();
    }

    public static Payee newPayee(User owner, Account target) {
        return Payee.builder()
                .id(101L)
                .owner(owner)
                .payeeAccountNumber(target.getAccountNumber())
                .nickname("New")
                .verifiedName(target.getOwner().getFullName())
                .addedAt(NOW.minus(Duration.ofHours(2)))
                .build();
    }
}
