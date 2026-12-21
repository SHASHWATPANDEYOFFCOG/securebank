package com.securebank.repository;

import com.securebank.entity.Account;
import com.securebank.entity.enums.AccountStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface AccountRepository extends JpaRepository<Account, Long> {

    Optional<Account> findByAccountNumber(String accountNumber);

    boolean existsByAccountNumber(String accountNumber);

    List<Account> findByOwnerIdOrderByCreatedAtAsc(Long ownerId);

    List<Account> findByOwnerIdAndStatus(Long ownerId, AccountStatus status);

    long countByStatus(AccountStatus status);

    @Query("select coalesce(sum(a.balance + a.reservedBalance), 0) from Account a where a.status <> com.securebank.entity.enums.AccountStatus.CLOSED")
    BigDecimal totalDeposits();

    @Query("""
            select a from Account a join a.owner o
            where (:status is null or a.status = :status)
              and (:search is null
                   or a.accountNumber like concat('%', :search, '%')
                   or lower(o.fullName) like lower(concat('%', :search, '%'))
                   or lower(o.email) like lower(concat('%', :search, '%')))
            """)
    Page<Account> search(@Param("search") String search, @Param("status") AccountStatus status, Pageable pageable);
}
