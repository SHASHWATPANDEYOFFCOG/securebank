package com.securebank.repository;

import java.util.List;
import java.util.Collection;
import com.securebank.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long>, JpaSpecificationExecutor<AuditLog> {

    Page<AuditLog> findByUserEmailIgnoreCase(String userEmail, Pageable pageable);

    List<AuditLog> findTop5ByUserEmailIgnoreCaseAndActionInOrderByTimestampDesc(String userEmail, Collection<String> actions);
}
