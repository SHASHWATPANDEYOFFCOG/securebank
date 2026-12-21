package com.securebank.entity;

import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "risk_assessments", indexes = @Index(name = "idx_risk_created", columnList = "createdAt"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RiskAssessment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "transaction_id", nullable = false, unique = true)
    private Transaction transaction;

    @Column(nullable = false)
    private int riskScore;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private RiskLevel riskLevel;

    /**
     * Stored as a child table rather than a JSON blob, so rule statistics
     * ("top triggered rules") are a plain GROUP BY query.
     */
    @Builder.Default
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "risk_assessment_rules", joinColumns = @JoinColumn(name = "risk_assessment_id"))
    @OrderColumn(name = "position")
    private List<TriggeredRule> triggeredRules = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private RiskDecision decision;

    @Column(nullable = false)
    private Instant createdAt;
}
