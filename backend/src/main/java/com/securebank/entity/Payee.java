package com.securebank.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "payees", uniqueConstraints =
        @UniqueConstraint(name = "uk_payee_owner_account", columnNames = {"owner_id", "payeeAccountNumber"}))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Payee {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(nullable = false, length = 12)
    private String payeeAccountNumber;

    @Column(nullable = false, length = 60)
    private String nickname;

    /** Holder name as recorded by the bank. Only ever shown to customers in masked form. */
    @Column(nullable = false, length = 120)
    private String verifiedName;

    @Column(nullable = false)
    private Instant addedAt;

    /** First successful transfer to this payee; null means the payee has never been paid. */
    private Instant firstTransferAt;
}
