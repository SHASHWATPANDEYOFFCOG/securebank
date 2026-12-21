package com.securebank.repository;

import com.securebank.entity.Payee;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PayeeRepository extends JpaRepository<Payee, Long> {

    List<Payee> findByOwnerIdOrderByAddedAtDesc(Long ownerId);

    Optional<Payee> findByOwnerIdAndPayeeAccountNumber(Long ownerId, String payeeAccountNumber);

    Optional<Payee> findByIdAndOwnerId(Long id, Long ownerId);

    boolean existsByOwnerIdAndPayeeAccountNumber(Long ownerId, String payeeAccountNumber);
}
