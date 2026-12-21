package com.securebank.entity;

import com.securebank.entity.enums.HoldStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/** A high-risk transfer in its cooling-off window. The transfer details live on {@link #transaction}. */
@Entity
@Table(name = "held_transfers", indexes = @Index(name = "idx_hold_status_until", columnList = "status,holdUntil"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class HeldTransfer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "transaction_id", nullable = false, unique = true)
    private Transaction transaction;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "risk_assessment_id", nullable = false, unique = true)
    private RiskAssessment riskAssessment;

    @Column(nullable = false)
    private Instant heldAt;

    @Column(nullable = false)
    private Instant holdUntil;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private HoldStatus status;

    private Instant resolvedAt;

    @Column(length = 160)
    private String resolvedBy;

    @Column(length = 255)
    private String resolutionNote;
}
