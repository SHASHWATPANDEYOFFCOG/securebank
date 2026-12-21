package com.securebank.repository;

import com.securebank.entity.Transaction;
import com.securebank.entity.enums.TransactionStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface TransactionRepository extends JpaRepository<Transaction, Long>, JpaSpecificationExecutor<Transaction> {

    Optional<Transaction> findByReferenceId(String referenceId);

    /** Money that has left (or is reserved to leave) the given accounts since {@code since}: used for the daily limit. */
    @Query("""
            select coalesce(sum(t.amount), 0) from Transaction t
            where t.fromAccount.id in :accountIds
              and t.type = com.securebank.entity.enums.TransactionType.TRANSFER
              and t.status in :statuses
              and t.timestamp >= :since
            """)
    BigDecimal sumOutgoingSince(@Param("accountIds") Collection<Long> accountIds,
                                @Param("statuses") Collection<TransactionStatus> statuses,
                                @Param("since") Instant since);

    /** Average completed outgoing transfer for a customer: the AMOUNT_SPIKE baseline. */
    @Query("""
            select avg(t.amount) from Transaction t
            where t.fromAccount.owner.id = :userId
              and t.type = com.securebank.entity.enums.TransactionType.TRANSFER
              and t.status = com.securebank.entity.enums.TransactionStatus.SUCCESS
              and t.timestamp >= :since
            """)
    Double averageOutgoingSince(@Param("userId") Long userId, @Param("since") Instant since);

    @Query("""
            select count(t) from Transaction t
            where t.fromAccount.owner.id = :userId
              and t.type = com.securebank.entity.enums.TransactionType.TRANSFER
              and t.status = com.securebank.entity.enums.TransactionStatus.SUCCESS
              and t.timestamp >= :since
            """)
    long countCompletedOutgoingSince(@Param("userId") Long userId, @Param("since") Instant since);

    /** Transfer attempts that passed validation (completed, pending, held or cancelled), for the VELOCITY rule. */
    @Query("""
            select count(t) from Transaction t
            where t.initiatedBy.id = :userId
              and t.type = com.securebank.entity.enums.TransactionType.TRANSFER
              and t.status <> com.securebank.entity.enums.TransactionStatus.FAILED
              and t.timestamp >= :since
            """)
    long countTransferAttemptsSince(@Param("userId") Long userId, @Param("since") Instant since);

    /** Accounts that received completed transfers from at least {@code minSenders} distinct accounts. */
    @Query("""
            select t.toAccount.id from Transaction t
            where t.type = com.securebank.entity.enums.TransactionType.TRANSFER
              and t.status = com.securebank.entity.enums.TransactionStatus.SUCCESS
              and t.timestamp >= :since
              and t.fromAccount is not null
            group by t.toAccount.id
            having count(distinct t.fromAccount.id) >= :minSenders
            """)
    List<Long> findFanInCandidates(@Param("since") Instant since, @Param("minSenders") long minSenders);

    @Query("""
            select t from Transaction t
            where t.toAccount.id = :accountId
              and t.type = com.securebank.entity.enums.TransactionType.TRANSFER
              and t.status = com.securebank.entity.enums.TransactionStatus.SUCCESS
              and t.timestamp >= :since
            order by t.timestamp asc
            """)
    List<Transaction> findCompletedInflows(@Param("accountId") Long accountId, @Param("since") Instant since);

    @Query("""
            select coalesce(sum(t.amount), 0) from Transaction t
            where t.fromAccount.id = :accountId
              and t.type = com.securebank.entity.enums.TransactionType.TRANSFER
              and t.status = com.securebank.entity.enums.TransactionStatus.SUCCESS
              and t.timestamp >= :from and t.timestamp <= :to
            """)
    BigDecimal sumCompletedOutflowsBetween(@Param("accountId") Long accountId,
                                           @Param("from") Instant from,
                                           @Param("to") Instant to);

    /** Every transaction touching any of the given accounts since a point in time, newest first. */
    @Query("""
            select t from Transaction t
            where (t.fromAccount.id in :accountIds or t.toAccount.id in :accountIds)
              and t.timestamp >= :since
            order by t.timestamp desc
            """)
    List<Transaction> findForAccountsSince(@Param("accountIds") Collection<Long> accountIds,
                                           @Param("since") Instant since);

    @Query("""
            select t from Transaction t
            where (t.fromAccount.id in :accountIds or t.toAccount.id in :accountIds)
            order by t.timestamp desc
            """)
    List<Transaction> findRecentForAccounts(@Param("accountIds") Collection<Long> accountIds, Pageable pageable);

    long countByTimestampAfter(Instant since);

    List<Transaction> findByStatusAndTimestampBefore(TransactionStatus status, Instant cutoff);

    List<Transaction> findByInitiatedByIdAndStatus(Long userId, TransactionStatus status);

    long countByInitiatedByIdAndStatus(Long userId, TransactionStatus status);
}
