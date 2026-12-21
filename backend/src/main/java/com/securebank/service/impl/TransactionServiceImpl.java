package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.transaction.TransactionDto;
import com.securebank.dto.transaction.TransactionFilter;
import com.securebank.entity.Account;
import com.securebank.entity.RiskAssessment;
import com.securebank.entity.Transaction;
import com.securebank.exception.InvalidTransferException;
import com.securebank.mapper.TransactionViewMapper;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.service.AccountService;
import com.securebank.service.TransactionService;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TransactionServiceImpl implements TransactionService {

    private static final Set<String> SORTABLE = Set.of("timestamp", "amount");
    private static final int MAX_PAGE_SIZE = 100;
    private static final int MAX_STATEMENT_DAYS = 366;

    private final AccountService accountService;
    private final TransactionRepository transactionRepository;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final TransactionViewMapper transactionViewMapper;
    private final StatementPdfGenerator statementPdfGenerator;
    private final AuditService auditService;
    private final SecureBankProperties properties;

    @Override
    @Transactional(readOnly = true)
    public PageResponse<TransactionDto> getHistory(Long accountId, TransactionFilter filter, Pageable pageable, String email) {
        Account account = accountService.requireOwnedAccount(accountId, email);
        Page<Transaction> page = transactionRepository.findAll(specFor(account.getId(), filter), sanitise(pageable));

        Map<Long, RiskAssessment> risks = page.isEmpty() ? Map.of()
                : riskAssessmentRepository.findByTransactionIdIn(page.getContent().stream().map(Transaction::getId).toList())
                .stream().collect(Collectors.toMap(ra -> ra.getTransaction().getId(), Function.identity()));
        Set<Long> viewer = Set.of(account.getId());
        return PageResponse.from(page, tx -> transactionViewMapper.toCustomerView(tx, viewer, risks.get(tx.getId())));
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] generateStatement(Long accountId, LocalDate from, LocalDate to, String email) {
        Account account = accountService.requireOwnedAccount(accountId, email);
        if (from.isAfter(to)) {
            throw new InvalidTransferException("The start date must be on or before the end date");
        }
        if (ChronoUnit.DAYS.between(from, to) > MAX_STATEMENT_DAYS) {
            throw new InvalidTransferException("A statement can cover at most one year");
        }
        TransactionFilter filter = new TransactionFilter(from, to, null, null, null, null, null);
        List<Transaction> rows = transactionRepository.findAll(specFor(account.getId(), filter),
                Sort.by(Sort.Direction.ASC, "timestamp"));
        Set<Long> viewer = Set.of(account.getId());
        List<TransactionDto> views = rows.stream()
                .map(tx -> transactionViewMapper.toCustomerView(tx, viewer, null))
                .toList();

        byte[] pdf = statementPdfGenerator.generate(account, views, from, to, ZoneId.of(properties.getTransfer().getZoneId()));
        auditService.log(email, AuditAction.STATEMENT_DOWNLOADED, "Account", account.getId(),
                "Statement " + from + " to " + to);
        return pdf;
    }

    private Specification<Transaction> specFor(Long accountId, TransactionFilter f) {
        ZoneId zone = ZoneId.of(properties.getTransfer().getZoneId());
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.or(
                    cb.equal(root.get("fromAccount").get("id"), accountId),
                    cb.equal(root.get("toAccount").get("id"), accountId)));
            if (f != null) {
                if (f.from() != null) {
                    predicates.add(cb.greaterThanOrEqualTo(root.get("timestamp"), f.from().atStartOfDay(zone).toInstant()));
                }
                if (f.to() != null) {
                    predicates.add(cb.lessThan(root.get("timestamp"), f.to().plusDays(1).atStartOfDay(zone).toInstant()));
                }
                if (f.type() != null) {
                    predicates.add(cb.equal(root.get("type"), f.type()));
                }
                if (f.status() != null) {
                    predicates.add(cb.equal(root.get("status"), f.status()));
                }
                if (f.minAmount() != null) {
                    predicates.add(cb.greaterThanOrEqualTo(root.get("amount"), f.minAmount()));
                }
                if (f.maxAmount() != null) {
                    predicates.add(cb.lessThanOrEqualTo(root.get("amount"), f.maxAmount()));
                }
                if (f.search() != null && !f.search().isBlank()) {
                    String like = "%" + f.search().trim().toLowerCase(Locale.ROOT) + "%";
                    predicates.add(cb.or(
                            cb.like(cb.lower(root.get("referenceId")), like),
                            cb.like(cb.lower(cb.coalesce(root.get("description"), "")), like)));
                }
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    /** Only whitelisted sort fields are accepted, so a crafted sort parameter can't probe the entity model. */
    private Pageable sanitise(Pageable pageable) {
        Sort sort = Sort.by(pageable.getSort().stream()
                .filter(order -> SORTABLE.contains(order.getProperty()))
                .toList());
        if (sort.isUnsorted()) {
            sort = Sort.by(Sort.Direction.DESC, "timestamp");
        }
        int size = Math.min(Math.max(pageable.getPageSize(), 1), MAX_PAGE_SIZE);
        return PageRequest.of(pageable.getPageNumber(), size, sort);
    }
}
