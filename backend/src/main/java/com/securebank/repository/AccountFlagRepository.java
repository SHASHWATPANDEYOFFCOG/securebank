package com.securebank.repository;

import com.securebank.entity.AccountFlag;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AccountFlagRepository extends JpaRepository<AccountFlag, Long> {

    Optional<AccountFlag> findFirstByAccountNumberAndFlagTypeAndStatusIn(String accountNumber, FlagType flagType,
                                                                       Collection<FlagStatus> statuses);

    boolean existsByAccountNumberAndStatus(String accountNumber, FlagStatus status);

    List<AccountFlag> findByAccountNumberAndStatus(String accountNumber, FlagStatus status);

    long countByStatus(FlagStatus status);

    long countByFlagTypeAndStatus(FlagType flagType, FlagStatus status);

    @Query("""
            select f from AccountFlag f
            where (:status is null or f.status = :status)
              and (:type is null or f.flagType = :type)
            """)
    Page<AccountFlag> search(@Param("status") FlagStatus status, @Param("type") FlagType type, Pageable pageable);
}
