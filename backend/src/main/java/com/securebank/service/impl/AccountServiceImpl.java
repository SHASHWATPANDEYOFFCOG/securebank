package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.account.AccountDto;
import com.securebank.dto.account.AccountSummaryDto;
import com.securebank.dto.account.MonthlyFlowDto;
import com.securebank.dto.account.OpenAccountRequest;
import com.securebank.dto.transaction.TransactionDto;
import com.securebank.entity.Account;
import com.securebank.entity.RiskAssessment;
import com.securebank.entity.Transaction;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.exception.AccountNotFoundException;
import com.securebank.exception.InvalidOperationException;
import com.securebank.exception.UnauthorizedAccessException;
import com.securebank.mapper.AccountMapper;
import com.securebank.mapper.TransactionViewMapper;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.service.AccountService;
import com.securebank.service.support.UserResolver;
import com.securebank.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AccountServiceImpl implements AccountService {

    static final String ACCOUNT_PREFIX = "5021";
    private static final int MAX_ACCOUNTS_PER_CUSTOMER = 5;
    private static final int MONTHS_OF_FLOW = 6;

    private final SecureRandom random = new SecureRandom();

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final AccountMapper accountMapper;
    private final TransactionViewMapper transactionViewMapper;
    private final UserResolver userResolver;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Override
    @Transactional
    public AccountDto openAccount(OpenAccountRequest request, String email) {
        User user = userResolver.require(email);
        List<Account> existing = accountRepository.findByOwnerIdOrderByCreatedAtAsc(user.getId());
        if (existing.stream().filter(a -> a.getStatus() != AccountStatus.CLOSED).count() >= MAX_ACCOUNTS_PER_CUSTOMER) {
            throw new InvalidOperationException("You can hold at most " + MAX_ACCOUNTS_PER_CUSTOMER + " accounts");
        }
        if (user.getPanicFrozenAt() != null) {
            throw new InvalidOperationException("Your accounts are frozen. Lift the Panic Freeze before opening a new account.");
        }

        Instant now = clock.instant();
        BigDecimal deposit = request.initialDeposit() == null ? BigDecimal.ZERO : MoneyUtils.scale(request.initialDeposit());
        Account account = accountRepository.save(Account.builder()
                .accountNumber(generateAccountNumber())
                .accountType(request.accountType())
                .balance(deposit)
                .status(AccountStatus.ACTIVE)
                .owner(user)
                .createdAt(now)
                .build());

        if (deposit.signum() > 0) {
            transactionRepository.save(Transaction.builder()
                    .referenceId(UUID.randomUUID().toString())
                    .toAccount(account)
                    .amount(deposit)
                    .type(TransactionType.DEPOSIT)
                    .status(TransactionStatus.SUCCESS)
                    .description("Opening deposit")
                    .initiatedBy(user)
                    .timestamp(now)
                    .completedAt(now)
                    .build());
        }
        auditService.log(email, AuditAction.ACCOUNT_OPENED, "Account", account.getId(),
                request.accountType() + " account opened with " + MoneyUtils.formatInr(deposit));
        return accountMapper.toDto(account);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AccountDto> getMyAccounts(String email) {
        User user = userResolver.require(email);
        return accountRepository.findByOwnerIdOrderByCreatedAtAsc(user.getId()).stream()
                .map(accountMapper::toDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public AccountDto getMyAccount(Long accountId, String email) {
        return accountMapper.toDto(requireOwnedAccount(accountId, email));
    }

    @Override
    @Transactional(readOnly = true)
    public Account requireOwnedAccount(Long accountId, String email) {
        User user = userResolver.require(email);
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new AccountNotFoundException("Account not found"));
        if (!account.getOwner().getId().equals(user.getId())) {
            auditService.log(email, AuditAction.UNAUTHORIZED_ACCESS, "Account", accountId,
                    "Attempted to access another customer's account");
            throw new UnauthorizedAccessException("You can only access your own accounts");
        }
        return account;
    }

    @Override
    @Transactional(readOnly = true)
    public AccountSummaryDto getSummary(String email) {
        User user = userResolver.require(email);
        List<Account> accounts = accountRepository.findByOwnerIdOrderByCreatedAtAsc(user.getId());
        Set<Long> ids = accounts.stream().map(Account::getId).collect(Collectors.toSet());

        BigDecimal totalBalance = accounts.stream().map(Account::getBalance).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalReserved = accounts.stream().map(Account::getReservedBalance).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (ids.isEmpty()) {
            return new AccountSummaryDto(totalBalance, totalReserved, 0, BigDecimal.ZERO, BigDecimal.ZERO, 0,
                    emptyMonths(), List.of());
        }

        ZoneId zone = ZoneId.of(properties.getTransfer().getZoneId());
        Instant now = clock.instant();
        YearMonth thisMonth = YearMonth.now(clock.withZone(zone));
        YearMonth firstMonth = thisMonth.minusMonths(MONTHS_OF_FLOW - 1L);
        Instant since = firstMonth.atDay(1).atStartOfDay(zone).toInstant();
        Instant thirtyDaysAgo = now.minus(Duration.ofDays(30));

        Map<YearMonth, BigDecimal[]> buckets = new LinkedHashMap<>();
        for (int i = 0; i < MONTHS_OF_FLOW; i++) {
            buckets.put(firstMonth.plusMonths(i), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
        }

        BigDecimal in30 = BigDecimal.ZERO;
        BigDecimal out30 = BigDecimal.ZERO;
        long count30 = 0;
        for (Transaction tx : transactionRepository.findForAccountsSince(ids, since)) {
            if (tx.getStatus() != TransactionStatus.SUCCESS) {
                continue;
            }
            boolean fromMine = tx.getFromAccount() != null && ids.contains(tx.getFromAccount().getId());
            boolean toMine = tx.getToAccount() != null && ids.contains(tx.getToAccount().getId());
            if (fromMine && toMine) {
                continue; // moving money between own accounts is neither income nor spending
            }
            BigDecimal[] bucket = buckets.get(YearMonth.from(tx.getTimestamp().atZone(zone)));
            boolean recent = tx.getTimestamp().isAfter(thirtyDaysAgo);
            if (toMine) {
                if (bucket != null) bucket[0] = bucket[0].add(tx.getAmount());
                if (recent) in30 = in30.add(tx.getAmount());
            } else if (fromMine) {
                if (bucket != null) bucket[1] = bucket[1].add(tx.getAmount());
                if (recent) out30 = out30.add(tx.getAmount());
            }
            if (recent) count30++;
        }

        List<MonthlyFlowDto> flow = new ArrayList<>();
        buckets.forEach((month, values) -> flow.add(toFlow(month, values[0], values[1])));

        List<Transaction> recent = transactionRepository.findRecentForAccounts(ids, PageRequest.of(0, 5));
        Map<Long, RiskAssessment> risks = risksFor(recent);
        List<TransactionDto> recentDtos = recent.stream()
                .map(tx -> transactionViewMapper.toCustomerView(tx, ids, risks.get(tx.getId())))
                .toList();

        return new AccountSummaryDto(totalBalance, totalReserved, accounts.size(), in30, out30, count30, flow, recentDtos);
    }

    private Map<Long, RiskAssessment> risksFor(List<Transaction> txs) {
        if (txs.isEmpty()) {
            return Map.of();
        }
        return riskAssessmentRepository.findByTransactionIdIn(txs.stream().map(Transaction::getId).toList()).stream()
                .collect(Collectors.toMap(ra -> ra.getTransaction().getId(), Function.identity()));
    }

    private List<MonthlyFlowDto> emptyMonths() {
        YearMonth thisMonth = YearMonth.now(clock.withZone(ZoneId.of(properties.getTransfer().getZoneId())));
        List<MonthlyFlowDto> months = new ArrayList<>();
        for (int i = MONTHS_OF_FLOW - 1; i >= 0; i--) {
            months.add(toFlow(thisMonth.minusMonths(i), BigDecimal.ZERO, BigDecimal.ZERO));
        }
        return months;
    }

    private static MonthlyFlowDto toFlow(YearMonth month, BigDecimal in, BigDecimal out) {
        return new MonthlyFlowDto(month.format(DateTimeFormatter.ofPattern("yyyy-MM")),
                month.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH), in, out);
    }

    /** 12 digits: the bank prefix plus 8 random digits, retried until unique. */
    private String generateAccountNumber() {
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = ACCOUNT_PREFIX + String.format("%08d", random.nextInt(100_000_000));
            if (!accountRepository.existsByAccountNumber(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Could not generate a unique account number");
    }
}
