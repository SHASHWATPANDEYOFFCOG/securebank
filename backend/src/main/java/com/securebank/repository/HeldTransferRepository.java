package com.securebank.repository;

import com.securebank.entity.HeldTransfer;
import com.securebank.entity.enums.HoldStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface HeldTransferRepository extends JpaRepository<HeldTransfer, Long> {

    @Query("select h.id from HeldTransfer h where h.status = :status and h.holdUntil <= :now")
    List<Long> findIdsByStatusAndHoldUntilBefore(@Param("status") HoldStatus status, @Param("now") Instant now);

    Optional<HeldTransfer> findByTransactionId(Long transactionId);

    @Query("select h from HeldTransfer h where h.transaction.initiatedBy.id = :userId and h.status = :status order by h.holdUntil asc")
    List<HeldTransfer> findByUserAndStatus(@Param("userId") Long userId, @Param("status") HoldStatus status);

    @Query("select h from HeldTransfer h where (:status is null or h.status = :status)")
    Page<HeldTransfer> findByOptionalStatus(@Param("status") HoldStatus status, Pageable pageable);

    @Query("select h from HeldTransfer h where h.status = :status and h.transaction.toAccount.accountNumber = :accountNumber")
    List<HeldTransfer> findByStatusAndReceiver(@Param("status") HoldStatus status, @Param("accountNumber") String accountNumber);

    long countByHeldAtAfter(Instant since);

    long countByStatus(HoldStatus status);

    List<HeldTransfer> findByHeldAtAfter(Instant since);
}
