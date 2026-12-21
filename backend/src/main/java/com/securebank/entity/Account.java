package com.securebank.entity;

import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.AccountType;
import com.securebank.entity.enums.FreezeReason;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "accounts",
        uniqueConstraints = @UniqueConstraint(name = "uk_accounts_number", columnNames = "accountNumber"),
        indexes = @Index(name = "idx_accounts_owner", columnList = "owner_id"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Account {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 12)
    private String accountNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AccountType accountType;

    /** Available balance. Money on a cooling-off hold has already been moved to {@link #reservedBalance}. */
    @Builder.Default
    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal balance = BigDecimal.ZERO;

    /** Funds reserved by held transfers: debited from the balance but not yet sent. */
    @Builder.Default
    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal reservedBalance = BigDecimal.ZERO;

    @Builder.Default
    @Column(nullable = false, length = 3)
    private String currency = "INR";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private AccountStatus status;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private FreezeReason freezeReason;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(nullable = false)
    private Instant createdAt;

    /** Optimistic locking: concurrent writes to the same balance fail instead of overwriting each other. */
    @Version
    private Long version;

    public boolean isActive() {
        return status == AccountStatus.ACTIVE;
    }

    public void debit(BigDecimal amount) {
        balance = balance.subtract(amount);
    }

    public void credit(BigDecimal amount) {
        balance = balance.add(amount);
    }

    /** Moves money from the available balance into the reserved bucket. */
    public void reserve(BigDecimal amount) {
        balance = balance.subtract(amount);
        reservedBalance = reservedBalance.add(amount);
    }

    /** Returns reserved money to the available balance (hold cancelled). */
    public void releaseReservation(BigDecimal amount) {
        reservedBalance = reservedBalance.subtract(amount);
        balance = balance.add(amount);
    }

    /** Removes reserved money that is leaving the account (hold released to the receiver). */
    public void consumeReservation(BigDecimal amount) {
        reservedBalance = reservedBalance.subtract(amount);
    }
}
