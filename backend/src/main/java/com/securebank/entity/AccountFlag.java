package com.securebank.entity;

import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "account_flags", indexes = @Index(name = "idx_flag_account", columnList = "accountNumber,status"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AccountFlag {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 12)
    private String accountNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private FlagType flagType;

    @Column(nullable = false)
    private int reportCount;

    @Column(nullable = false, length = 500)
    private String reason;

    @Column(nullable = false)
    private Instant flaggedAt;

    @Column(length = 160)
    private String reviewedBy;

    private Instant reviewedAt;

    @Column(length = 500)
    private String reviewNote;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private FlagStatus status;
}
