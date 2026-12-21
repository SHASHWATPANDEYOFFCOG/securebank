package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.admin.AdminAccountDto;
import com.securebank.dto.admin.AdminOverviewDto;
import com.securebank.dto.admin.AdminTransactionDto;
import com.securebank.dto.admin.AdminUserDto;
import com.securebank.dto.admin.AuditLogDto;
import com.securebank.dto.common.PageResponse;
import com.securebank.entity.Account;
import com.securebank.entity.AuditLog;
import com.securebank.entity.RiskAssessment;
import com.securebank.entity.Transaction;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FreezeReason;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.Role;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.exception.AccountNotFoundException;
import com.securebank.exception.InvalidOperationException;
import com.securebank.mapper.AccountMapper;
import com.securebank.mapper.AuditLogMapper;
import com.securebank.mapper.TransactionViewMapper;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.AuditLogRepository;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.repository.UserRepository;
import com.securebank.service.AdminService;
import com.securebank.util.MaskingUtils;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminServiceImpl implements AdminService {

    private static final int MAX_PAGE_SIZE = 100;

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final AuditLogRepository auditLogRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final HeldTransferRepository heldTransferRepository;
    private final AccountMapper accountMapper;
    private final AuditLogMapper auditLogMapper;
    private final TransactionViewMapper transactionViewMapper;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public AdminOverviewDto getOverview() {
        ZoneId zone = zone();
        long totalUsers = userRepository.count();
        long admins = userRepository.findAll().stream().filter(u -> u.getRole() == Role.ADMIN).count();
        return new AdminOverviewDto(
                totalUsers,
                totalUsers - admins,
                accountRepository.count(),
                accountRepository.countByStatus(AccountStatus.ACTIVE),
                accountRepository.countByStatus(AccountStatus.FROZEN),
                accountRepository.totalDeposits(),
                transactionRepository.countByTimestampAfter(LocalDate.now(clock.withZone(zone)).atStartOfDay(zone).toInstant()),
                accountFlagRepository.countByStatus(FlagStatus.OPEN),
                heldTransferRepository.countByStatus(HoldStatus.HELD));
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminUserDto> getUsers(String search, Pageable pageable) {
        return PageResponse.from(userRepository.search(blankToNull(search), page(pageable, "createdAt")),
                u -> new AdminUserDto(u.getId(), u.getFullName(), u.getEmail(), u.getRole(), u.isActive(), u.getCreatedAt(),
                        accountRepository.findByOwnerIdOrderByCreatedAtAsc(u.getId()).size(), u.getPanicFrozenAt()));
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminAccountDto> getAccounts(String search, AccountStatus status, Pageable pageable) {
        return PageResponse.from(accountRepository.search(blankToNull(search), status, page(pageable, "createdAt")),
                accountMapper::toAdminDto);
    }

    @Override
    @Transactional
    public AdminAccountDto freezeAccount(Long accountId, String adminEmail) {
        Account account = requireAccount(accountId);
        if (account.getStatus() == AccountStatus.CLOSED) {
            throw new InvalidOperationException("A closed account cannot be frozen");
        }
        if (account.getStatus() == AccountStatus.FROZEN) {
            throw new InvalidOperationException("This account is already frozen");
        }
        account.setStatus(AccountStatus.FROZEN);
        account.setFreezeReason(FreezeReason.ADMIN);
        auditService.log(adminEmail, AuditAction.ACCOUNT_FROZEN, "Account", accountId,
                "Admin froze " + MaskingUtils.maskAccountNumber(account.getAccountNumber()));
        return accountMapper.toAdminDto(account);
    }

    @Override
    @Transactional
    public AdminAccountDto unfreezeAccount(Long accountId, String adminEmail) {
        Account account = requireAccount(accountId);
        if (account.getStatus() != AccountStatus.FROZEN) {
            throw new InvalidOperationException("This account is not frozen");
        }
        if (accountFlagRepository.existsByAccountNumberAndStatus(account.getAccountNumber(), FlagStatus.CONFIRMED)) {
            throw new InvalidOperationException("This account has a confirmed fraud flag and must stay frozen");
        }
        account.setStatus(AccountStatus.ACTIVE);
        account.setFreezeReason(null);
        auditService.log(adminEmail, AuditAction.ACCOUNT_UNFROZEN, "Account", accountId,
                "Admin unfroze " + MaskingUtils.maskAccountNumber(account.getAccountNumber()));
        return accountMapper.toAdminDto(account);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminTransactionDto> getTransactions(String search, TransactionType type, TransactionStatus status,
                                                             Pageable pageable) {
        Specification<Transaction> spec = (root, query, cb) -> {
            List<Predicate> p = new ArrayList<>();
            if (type != null) p.add(cb.equal(root.get("type"), type));
            if (status != null) p.add(cb.equal(root.get("status"), status));
            String s = blankToNull(search);
            if (s != null) {
                String like = "%" + s.toLowerCase(Locale.ROOT) + "%";
                p.add(cb.or(
                        cb.like(cb.lower(root.get("referenceId")), like),
                        cb.like(cb.lower(cb.coalesce(root.get("description"), "")), like)));
            }
            return cb.and(p.toArray(Predicate[]::new));
        };
        Page<Transaction> page = transactionRepository.findAll(spec, page(pageable, "timestamp"));
        Map<Long, RiskAssessment> risks = page.isEmpty() ? Map.of()
                : riskAssessmentRepository.findByTransactionIdIn(page.getContent().stream().map(Transaction::getId).toList())
                .stream().collect(Collectors.toMap(ra -> ra.getTransaction().getId(), Function.identity()));
        return PageResponse.from(page, tx -> transactionViewMapper.toAdminView(tx, risks.get(tx.getId())));
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AuditLogDto> getAuditLogs(String userEmail, String action, LocalDate from, LocalDate to,
                                                  Pageable pageable) {
        ZoneId zone = zone();
        Specification<AuditLog> spec = (root, query, cb) -> {
            List<Predicate> p = new ArrayList<>();
            String email = blankToNull(userEmail);
            if (email != null) p.add(cb.like(cb.lower(root.get("userEmail")), "%" + email.toLowerCase(Locale.ROOT) + "%"));
            String act = blankToNull(action);
            if (act != null) p.add(cb.equal(root.get("action"), act.toUpperCase(Locale.ROOT)));
            if (from != null) p.add(cb.greaterThanOrEqualTo(root.get("timestamp"), from.atStartOfDay(zone).toInstant()));
            if (to != null) p.add(cb.lessThan(root.get("timestamp"), to.plusDays(1).atStartOfDay(zone).toInstant()));
            return cb.and(p.toArray(Predicate[]::new));
        };
        return PageResponse.from(auditLogRepository.findAll(spec, page(pageable, "timestamp")), auditLogMapper::toDto);
    }

    private Account requireAccount(Long id) {
        return accountRepository.findById(id).orElseThrow(() -> new AccountNotFoundException("Account not found"));
    }

    private ZoneId zone() {
        return ZoneId.of(properties.getTransfer().getZoneId());
    }

    /** Newest first by default; caps page size. */
    private static Pageable page(Pageable pageable, String defaultSort) {
        Sort sort = pageable.getSort().isSorted() ? pageable.getSort() : Sort.by(Sort.Direction.DESC, defaultSort);
        return PageRequest.of(pageable.getPageNumber(), Math.min(Math.max(pageable.getPageSize(), 1), MAX_PAGE_SIZE), sort);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
