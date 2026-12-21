package com.securebank.repository;

import com.securebank.entity.RiskAssessment;
import com.securebank.entity.enums.RiskDecision;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RiskAssessmentRepository extends JpaRepository<RiskAssessment, Long> {

    Optional<RiskAssessment> findByTransactionId(Long transactionId);

    @Query("select ra from RiskAssessment ra where ra.transaction.initiatedBy.id = :userId order by ra.createdAt desc, ra.id desc")
    List<RiskAssessment> findRecentForUser(@Param("userId") Long userId, Pageable pageable);

    @Query("select ra.riskLevel, count(ra) from RiskAssessment ra where ra.createdAt >= :since group by ra.riskLevel")
    List<Object[]> countByLevelSince(@Param("since") Instant since);

    @Query("""
            select ra.riskLevel, count(ra) from RiskAssessment ra
            where ra.transaction.initiatedBy.id = :userId
            group by ra.riskLevel
            """)
    List<Object[]> countByLevelForUser(@Param("userId") Long userId);

    @Query("""
            select r.code, count(ra) from RiskAssessment ra join ra.triggeredRules r
            where ra.createdAt >= :since
            group by r.code
            order by count(ra) desc
            """)
    List<Object[]> countTriggeredRulesSince(@Param("since") Instant since);

    long countByDecisionIn(Collection<RiskDecision> decisions);

    long countByDecisionInAndCreatedAtAfter(Collection<RiskDecision> decisions, Instant since);

    @Query("select coalesce(sum(ra.transaction.amount), 0) from RiskAssessment ra where ra.decision in :decisions")
    BigDecimal sumAmountByDecisionIn(@Param("decisions") Collection<RiskDecision> decisions);

    @Query("""
            select count(ra) from RiskAssessment ra
            where ra.transaction.initiatedBy.id = :userId and ra.decision in :decisions
            """)
    long countForUserByDecisionIn(@Param("userId") Long userId, @Param("decisions") Collection<RiskDecision> decisions);

    @Query("""
            select coalesce(sum(ra.transaction.amount), 0) from RiskAssessment ra
            where ra.transaction.initiatedBy.id = :userId and ra.decision in :decisions
            """)
    BigDecimal sumAmountForUserByDecisionIn(@Param("userId") Long userId,
                                            @Param("decisions") Collection<RiskDecision> decisions);

    @Query("""
            select count(distinct ra.transaction.toAccount.id) from RiskAssessment ra join ra.triggeredRules r
            where ra.transaction.initiatedBy.id = :userId and r.code = 'FLAGGED_RECEIVER'
            """)
    long countFlaggedReceiversForUser(@Param("userId") Long userId);

    List<RiskAssessment> findByTransactionIdIn(Collection<Long> transactionIds);
}
