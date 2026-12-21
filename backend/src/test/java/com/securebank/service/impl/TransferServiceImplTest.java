package com.securebank.service.impl;

import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.transfer.TransferOutcome;
import com.securebank.dto.transfer.TransferRequest;
import com.securebank.dto.transfer.TransferResponse;
import com.securebank.entity.Account;
import com.securebank.entity.HeldTransfer;
import com.securebank.entity.Payee;
import com.securebank.entity.RiskAssessment;
import com.securebank.entity.Transaction;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.exception.AccountNotActiveException;
import com.securebank.exception.DailyLimitExceededException;
import com.securebank.exception.InsufficientBalanceException;
import com.securebank.exception.InvalidOperationException;
import com.securebank.exception.InvalidTransferException;
import com.securebank.exception.PayeeRequiredException;
import com.securebank.exception.UnauthorizedAccessException;
import com.securebank.fraud.HoldProcessor;
import com.securebank.fraud.RiskEngine;
import com.securebank.fraud.RiskResult;
import com.securebank.fraud.RuleResult;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.PayeeRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.service.support.RiskViewMapper;
import com.securebank.service.support.TransactionRecorder;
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
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class TransferServiceImplTest {

    private static final String EMAIL = "priya@securebank.dev";

    @Mock UserResolver userResolver;
    @Mock AccountRepository accountRepository;
    @Mock TransactionRepository transactionRepository;
    @Mock PayeeRepository payeeRepository;
    @Mock RiskAssessmentRepository riskAssessmentRepository;
    @Mock HeldTransferRepository heldTransferRepository;
    @Mock AccountFlagRepository accountFlagRepository;
    @Mock RiskEngine riskEngine;
    @Mock HoldProcessor holdProcessor;
    @Mock TransactionRecorder transactionRecorder;
    @Mock RiskViewMapper riskViewMapper;
    @Mock AuditService auditService;

    private SecureBankProperties properties;
    private TransferServiceImpl service;
    private User sender;
    private Account from;
    private Account to;
    private Payee payee;

    @BeforeEach
    void setUp() {
        properties = new SecureBankProperties();
        service = new TransferServiceImpl(userResolver, accountRepository, transactionRepository, payeeRepository,
                riskAssessmentRepository, heldTransferRepository, accountFlagRepository, riskEngine, holdProcessor,
                transactionRecorder, riskViewMapper, auditService, properties, Clock.fixed(NOW, ZoneOffset.UTC));

        sender = Fixtures.user(1, EMAIL);
        User receiver = Fixtures.user(2, "rahul@securebank.dev");
        from = Fixtures.account(10, "502100001001", sender, "10000.00");
        to = Fixtures.account(20, "502100002001", receiver, "2000.00");
        payee = Fixtures.establishedPayee(sender, to);

        when(userResolver.require(EMAIL)).thenReturn(sender);
        when(accountRepository.findByAccountNumber(from.getAccountNumber())).thenReturn(Optional.of(from));
        when(accountRepository.findByAccountNumber(to.getAccountNumber())).thenReturn(Optional.of(to));
        when(accountRepository.findByOwnerIdOrderByCreatedAtAsc(1L)).thenReturn(List.of(from));
        when(payeeRepository.findByOwnerIdAndPayeeAccountNumber(1L, to.getAccountNumber())).thenReturn(Optional.of(payee));
        when(accountFlagRepository.existsByAccountNumberAndStatus(anyString(), eq(FlagStatus.CONFIRMED))).thenReturn(false);
        when(transactionRepository.sumOutgoingSince(anyCollection(), anyCollection(), any())).thenReturn(BigDecimal.ZERO);
        when(transactionRepository.save(any(Transaction.class))).thenAnswer(inv -> inv.getArgument(0));
        when(riskAssessmentRepository.save(any(RiskAssessment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(heldTransferRepository.save(any(HeldTransfer.class))).thenAnswer(inv -> inv.getArgument(0));
        riskIs(0, RiskLevel.LOW);
    }

    private void riskIs(int score, RiskLevel level, RuleResult... rules) {
        when(riskEngine.assess(any())).thenReturn(new RiskResult(score, level, List.of(rules)));
    }

    private TransferRequest request(String amount) {
        return new TransferRequest(from.getAccountNumber(), to.getAccountNumber(), new BigDecimal(amount), "Rent");
    }

    @Test
    void lowRiskTransferCompletesImmediately() {
        TransferResponse response = service.transfer(request("500"), EMAIL);

        assertThat(response.outcome()).isEqualTo(TransferOutcome.COMPLETED);
        assertThat(response.status()).isEqualTo(TransactionStatus.SUCCESS);
        assertThat(from.getBalance()).isEqualByComparingTo("9500.00");
        assertThat(to.getBalance()).isEqualByComparingTo("2500.00");

        ArgumentCaptor<RiskAssessment> ra = ArgumentCaptor.forClass(RiskAssessment.class);
        verify(riskAssessmentRepository).save(ra.capture());
        assertThat(ra.getValue().getDecision()).isEqualTo(RiskDecision.ALLOWED);
    }

    @Test
    void riskIsAssessedBeforeAnyMoneyMoves() {
        when(riskEngine.assess(any())).thenAnswer(inv -> {
            assertThat(from.getBalance()).isEqualByComparingTo("10000.00");
            return new RiskResult(0, RiskLevel.LOW, List.of());
        });
        service.transfer(request("500"), EMAIL);
        verify(riskEngine).assess(any());
    }

    @Test
    void insufficientBalanceIsRejectedAndRecorded() {
        assertThatThrownBy(() -> service.transfer(request("20000"), EMAIL))
                .isInstanceOf(InsufficientBalanceException.class);

        assertThat(from.getBalance()).isEqualByComparingTo("10000.00");
        verify(transactionRecorder).recordFailedTransfer(eq(1L), eq(EMAIL), eq(10L), eq(20L), any(), any(), anyString());
        verify(riskEngine, never()).assess(any());
    }

    @Test
    void sameAccountTransferIsRejected() {
        TransferRequest same = new TransferRequest(from.getAccountNumber(), from.getAccountNumber(), BigDecimal.TEN, null);
        assertThatThrownBy(() -> service.transfer(same, EMAIL)).isInstanceOf(InvalidTransferException.class);
        verify(transactionRecorder).recordFailedTransfer(eq(1L), eq(EMAIL), eq(10L), eq(null), any(), any(), anyString());
    }

    @Test
    void frozenSenderAccountCannotTransfer() {
        from.setStatus(AccountStatus.FROZEN);
        assertThatThrownBy(() -> service.transfer(request("500"), EMAIL)).isInstanceOf(AccountNotActiveException.class);
        assertThat(to.getBalance()).isEqualByComparingTo("2000.00");
    }

    @Test
    void frozenReceiverAccountCannotReceive() {
        to.setStatus(AccountStatus.FROZEN);
        assertThatThrownBy(() -> service.transfer(request("500"), EMAIL)).isInstanceOf(AccountNotActiveException.class);
    }

    @Test
    void dailyLimitExceededIsRejected() {
        properties.getTransfer().setDailyLimit(new BigDecimal("100000"));
        when(transactionRepository.sumOutgoingSince(anyCollection(), anyCollection(), any()))
                .thenReturn(new BigDecimal("99800"));
        assertThatThrownBy(() -> service.transfer(request("500"), EMAIL))
                .isInstanceOf(DailyLimitExceededException.class)
                .hasMessageContaining("Rs. 200.00");
    }

    @Test
    void cannotTransferFromSomeoneElsesAccount() {
        from.setOwner(Fixtures.user(99, "other@test.dev"));
        assertThatThrownBy(() -> service.transfer(request("500"), EMAIL)).isInstanceOf(UnauthorizedAccessException.class);
        verify(transactionRecorder, never()).recordFailedTransfer(anyLong(), anyString(), any(), any(), any(), any(), anyString());
    }

    @Test
    void newAccountMustBeSavedAsPayeeFirst() {
        when(payeeRepository.findByOwnerIdAndPayeeAccountNumber(anyLong(), anyString())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.transfer(request("500"), EMAIL)).isInstanceOf(PayeeRequiredException.class);
    }

    @Test
    void ownAccountTransferDoesNotNeedAPayee() {
        to.setOwner(sender);
        when(payeeRepository.findByOwnerIdAndPayeeAccountNumber(anyLong(), anyString())).thenReturn(Optional.empty());
        assertThat(service.transfer(request("500"), EMAIL).outcome()).isEqualTo(TransferOutcome.COMPLETED);
    }

    @Test
    void mediumRiskWaitsForConfirmationWithoutMovingMoney() {
        riskIs(50, RiskLevel.MEDIUM, RuleResult.triggered("NEW_PAYEE", 25, "first"), RuleResult.triggered("AMOUNT_SPIKE", 25, "6x"));

        TransferResponse response = service.transfer(request("5000"), EMAIL);

        assertThat(response.outcome()).isEqualTo(TransferOutcome.CONFIRMATION_REQUIRED);
        assertThat(response.status()).isEqualTo(TransactionStatus.PENDING);
        assertThat(response.confirmBy()).isEqualTo(NOW.plus(Duration.ofMinutes(15)));
        assertThat(response.safetyTips()).isNotEmpty();
        assertThat(from.getBalance()).isEqualByComparingTo("10000.00");
        assertThat(to.getBalance()).isEqualByComparingTo("2000.00");
    }

    @Test
    void highRiskIsHeldWithFundsReserved() {
        riskIs(85, RiskLevel.HIGH, RuleResult.triggered("FLAGGED_RECEIVER", 40, "reported"));

        TransferResponse response = service.transfer(request("5000"), EMAIL);

        assertThat(response.outcome()).isEqualTo(TransferOutcome.HELD);
        assertThat(response.holdUntil()).isEqualTo(NOW.plus(Duration.ofMinutes(30)));
        assertThat(from.getBalance()).isEqualByComparingTo("5000.00");
        assertThat(from.getReservedBalance()).isEqualByComparingTo("5000.00");
        assertThat(to.getBalance()).isEqualByComparingTo("2000.00");

        ArgumentCaptor<HeldTransfer> hold = ArgumentCaptor.forClass(HeldTransfer.class);
        verify(heldTransferRepository).save(hold.capture());
        assertThat(hold.getValue().getStatus()).isEqualTo(HoldStatus.HELD);
    }

    @Test
    void transferToConfirmedMuleIsBlocked() {
        when(accountFlagRepository.existsByAccountNumberAndStatus(to.getAccountNumber(), FlagStatus.CONFIRMED)).thenReturn(true);

        TransferResponse response = service.transfer(request("500"), EMAIL);

        assertThat(response.outcome()).isEqualTo(TransferOutcome.BLOCKED);
        assertThat(response.status()).isEqualTo(TransactionStatus.FAILED);
        assertThat(from.getBalance()).isEqualByComparingTo("10000.00");
        ArgumentCaptor<RiskAssessment> ra = ArgumentCaptor.forClass(RiskAssessment.class);
        verify(riskAssessmentRepository).save(ra.capture());
        assertThat(ra.getValue().getDecision()).isEqualTo(RiskDecision.BLOCKED);
        assertThat(ra.getValue().getRiskScore()).isEqualTo(100);
    }

    private Transaction pendingTransaction(java.time.Instant createdAt) {
        Transaction tx = Transaction.builder().id(5L).referenceId(UUID.randomUUID().toString())
                .fromAccount(from).toAccount(to).amount(new BigDecimal("4000.00"))
                .type(TransactionType.TRANSFER).status(TransactionStatus.PENDING)
                .initiatedBy(sender).timestamp(createdAt).build();
        RiskAssessment ra = RiskAssessment.builder().transaction(tx).riskScore(50).riskLevel(RiskLevel.MEDIUM)
                .decision(RiskDecision.PENDING_CONFIRMATION).createdAt(createdAt).build();
        when(transactionRepository.findByReferenceId(tx.getReferenceId())).thenReturn(Optional.of(tx));
        when(riskAssessmentRepository.findByTransactionId(5L)).thenReturn(Optional.of(ra));
        return tx;
    }

    @Test
    void confirmingAMediumRiskTransferCompletesIt() {
        Transaction tx = pendingTransaction(NOW.minus(Duration.ofMinutes(2)));

        TransferResponse response = service.confirm(tx.getReferenceId(), EMAIL);

        assertThat(response.outcome()).isEqualTo(TransferOutcome.COMPLETED);
        assertThat(from.getBalance()).isEqualByComparingTo("6000.00");
        assertThat(to.getBalance()).isEqualByComparingTo("6000.00");
        assertThat(riskAssessmentRepository.findByTransactionId(5L).orElseThrow().getDecision())
                .isEqualTo(RiskDecision.CONFIRMED_BY_USER);
    }

    @Test
    void confirmationAfterTheWindowIsRejected() {
        Transaction tx = pendingTransaction(NOW.minus(Duration.ofMinutes(16)));
        assertThatThrownBy(() -> service.confirm(tx.getReferenceId(), EMAIL)).isInstanceOf(InvalidOperationException.class);
        assertThat(from.getBalance()).isEqualByComparingTo("10000.00");
    }

    @Test
    void cancellingAPendingTransferRecordsTheCustomersDecision() {
        Transaction tx = pendingTransaction(NOW.minus(Duration.ofMinutes(1)));
        TransferResponse response = service.cancel(tx.getReferenceId(), EMAIL);
        assertThat(response.outcome()).isEqualTo(TransferOutcome.CANCELLED);
        assertThat(riskAssessmentRepository.findByTransactionId(5L).orElseThrow().getDecision())
                .isEqualTo(RiskDecision.CANCELLED_BY_USER);
    }

    @Test
    void cancellingAHeldTransferRefundsThroughTheHoldProcessor() {
        Transaction tx = pendingTransaction(NOW.minus(Duration.ofMinutes(1)));
        tx.setStatus(TransactionStatus.HELD);
        HeldTransfer hold = HeldTransfer.builder().id(9L).transaction(tx).status(HoldStatus.HELD)
                .holdUntil(NOW.plus(Duration.ofMinutes(29))).heldAt(NOW).build();
        when(heldTransferRepository.findByTransactionId(5L)).thenReturn(Optional.of(hold));

        service.cancel(tx.getReferenceId(), EMAIL);

        verify(holdProcessor).refund(eq(hold), eq(HoldStatus.CANCELLED), eq(RiskDecision.CANCELLED_BY_USER), eq(EMAIL), anyString());
    }

    @Test
    void customersCannotTouchOtherCustomersTransfers() {
        Transaction tx = pendingTransaction(NOW);
        tx.setInitiatedBy(Fixtures.user(99, "other@test.dev"));
        assertThatThrownBy(() -> service.cancel(tx.getReferenceId(), EMAIL)).isInstanceOf(UnauthorizedAccessException.class);
    }
}
