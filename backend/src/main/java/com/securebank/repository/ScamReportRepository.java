package com.securebank.repository;

import com.securebank.entity.ScamReport;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ScamReportRepository extends JpaRepository<ScamReport, Long> {

    @Query("select count(distinct r.reportedBy.id) from ScamReport r where r.reportedAccountNumber = :accountNumber")
    long countDistinctReporters(@Param("accountNumber") String accountNumber);

    List<ScamReport> findByReportedByIdOrderByCreatedAtDesc(Long userId);

    @Query("""
            select r from ScamReport r
            where :search is null or r.reportedAccountNumber like concat('%', :search, '%')
            """)
    Page<ScamReport> search(@Param("search") String search, Pageable pageable);

    @Query("select r.category, count(r) from ScamReport r group by r.category")
    List<Object[]> countByCategory();
}
