package com.securebank.service.impl;

import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.account.AccountDto;
import com.securebank.dto.account.AccountSummaryDto;
import com.securebank.dto.account.OpenAccountRequest;
import com.securebank.entity.Account;
import com.securebank.entity.Transaction;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.AccountType;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.exception.AccountNotFoundException;
import com.securebank.exception.InvalidOperationException;
import com.securebank.exception.UnauthorizedAccessException;
import com.securebank.mapper.AccountMapper;
import com.securebank.mapper.AccountMapperImpl;
import com.securebank.mapper.TransactionViewMapper;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.service.support.UserResolver;
import com.securebank.support.Fixtures;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static com.securebank.support.Fixtures.NOW;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AccountServiceImplTest {

    private static final String EMAIL = "priya@securebank.dev";

    @Mock AccountRepository accountRepository;
    @Mock TransactionRepository transactionRepository;
    @Mock RiskAssessmentRepository riskAssessmentRepository;
    @Mock UserResolver userResolver;
    @Mock AuditService auditService;

    private final AccountMapper accountMapper = new AccountMapperImpl();
    private AccountServiceImpl service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new AccountServiceImpl(accountRepository, transactionRepository, riskAssessmentRepository, accountMapper,
                new TransactionViewMapper(), userResolver, auditService, new SecureBankProperties(),
                Clock.fixed(NOW, ZoneOffset.UTC));
        user = Fixtures.user(1, EMAIL);
        when(userResolver.require(EMAIL)).thenReturn(user);
        when(accountRepository.save(any(Account.class))).thenAnswer(inv -> {
            Account a = inv.getArgument(0);
            a.setId(42L);
            return a;
        });
        when(accountRepository.existsByAccountNumber(anyString())).thenReturn(false);
    }

    @Test
    void opensAccountWithTwelveDigitNumberAndRecordsOpeningDeposit() {
        AccountDto dto = service.openAccount(new OpenAccountRequest(AccountType.SAVINGS, new BigDecimal("5000")), EMAIL);

        assertThat(dto.accountNumber()).hasSize(12).startsWith("5021").containsOnlyDigits();
        assertThat(dto.maskedAccountNumber()).isEqualTo("****" + dto.accountNumber().substring(8));
        assertThat(dto.balance()).isEqualByComparingTo("5000.00");
        assertThat(dto.status()).isEqualTo(AccountStatus.ACTIVE);

        ArgumentCaptor<Transaction> tx = ArgumentCaptor.forClass(Transaction.class);
        verify(transactionRepository).save(tx.capture());
        assertThat(tx.getValue().getType()).isEqualTo(TransactionType.DEPOSIT);
        assertThat(tx.getValue().getStatus()).isEqualTo(TransactionStatus.SUCCESS);
    }

    @Test
    void openingWithoutDepositCreatesNoTransaction() {
        AccountDto dto = service.openAccount(new OpenAccountRequest(AccountType.CURRENT, null), EMAIL);
        assertThat(dto.balance()).isEqualByComparingTo("0");
        verify(transactionRepository, never()).save(any());
    }

    @Test
    void retriesWhenGeneratedNumberAlreadyExists() {
        when(accountRepository.existsByAccountNumber(anyString())).thenReturn(true, true, false);
        AccountDto dto = service.openAccount(new OpenAccountRequest(AccountType.SAVINGS, null), EMAIL);
        assertThat(dto.accountNumber()).hasSize(12);
    }

    @Test
    void limitsCustomersToFiveAccounts() {
        List<Account> five = java.util.stream.IntStream.range(0, 5)
                .mapToObj(i -> Fixtures.account(i, "50210000000" + i, user, "0")).toList();
        when(accountRepository.findByOwnerIdOrderByCreatedAtAsc(1L)).thenReturn(five);
        assertThatThrownBy(() -> service.openAccount(new OpenAccountRequest(AccountType.SAVINGS, null), EMAIL))
                .isInstanceOf(InvalidOperationException.class);
    }

    @Test
    void cannotOpenAccountsWhilePanicFrozen() {
        user.setPanicFrozenAt(NOW.minus(Duration.ofMinutes(5)));
        assertThatThrownBy(() -> service.openAccount(new OpenAccountRequest(AccountType.SAVINGS, null), EMAIL))
                .isInstanceOf(InvalidOperationException.class);
    }

    @Test
    void ownerCanReadTheirAccount() {
        Account account = Fixtures.account(7, "502100000007", user, "100");
        when(accountRepository.findById(7L)).thenReturn(Optional.of(account));
        assertThat(service.getMyAccount(7L, EMAIL).accountNumber()).isEqualTo("502100000007");
    }

    @Test
    void customersCannotReadOtherCustomersAccounts() {
        Account someoneElses = Fixtures.account(8, "502100000008", Fixtures.user(2, "x@test.dev"), "100");
        when(accountRepository.findById(8L)).thenReturn(Optional.of(someoneElses));
        assertThatThrownBy(() -> service.getMyAccount(8L, EMAIL)).isInstanceOf(UnauthorizedAccessException.class);
    }

    @Test
    void missingAccountIsNotFound() {
        when(accountRepository.findById(9L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getMyAccount(9L, EMAIL)).isInstanceOf(AccountNotFoundException.class);
    }

    @Test
    void summaryTotalsBalancesAndSplitsMoneyInAndOut() {
        Account mine = Fixtures.account(1, "502100000001", user, "9000");
        Account theirs = Fixtures.account(2, "502100000002", Fixtures.user(2, "r@test.dev"), "100");
        when(accountRepository.findByOwnerIdOrderByCreatedAtAsc(1L)).thenReturn(List.of(mine));
        Transaction in = tx(theirs, mine, "3000", NOW.minus(Duration.ofDays(3)));
        Transaction out = tx(mine, theirs, "1000", NOW.minus(Duration.ofDays(2)));
        when(transactionRepository.findForAccountsSince(anyCollection(), any())).thenReturn(List.of(out, in));
        when(transactionRepository.findRecentForAccounts(anyCollection(), any())).thenReturn(List.of(out, in));
        when(riskAssessmentRepository.findByTransactionIdIn(anyCollection())).thenReturn(List.of());

        AccountSummaryDto summary = service.getSummary(EMAIL);

        assertThat(summary.totalBalance()).isEqualByComparingTo("9000");
        assertThat(summary.moneyIn30d()).isEqualByComparingTo("3000");
        assertThat(summary.moneyOut30d()).isEqualByComparingTo("1000");
        assertThat(summary.monthlyFlow()).hasSize(6);
        assertThat(summary.recentTransactions()).extracting("direction").containsExactly("DEBIT", "CREDIT");
    }

    private Transaction tx(Account from, Account to, String amount, java.time.Instant when) {
        return Transaction.builder().id((long) amount.hashCode()).referenceId(UUID.randomUUID().toString())
                .fromAccount(from).toAccount(to).amount(new BigDecimal(amount)).type(TransactionType.TRANSFER)
                .status(TransactionStatus.SUCCESS).timestamp(when).build();
    }
}
