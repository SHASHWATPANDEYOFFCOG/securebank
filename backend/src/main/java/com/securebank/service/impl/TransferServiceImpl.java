package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.transfer.HeldTransferDto;
import com.securebank.dto.transfer.TransferLimitsDto;
import com.securebank.dto.transfer.TransferOutcome;
import com.securebank.dto.transfer.TransferRequest;
import com.securebank.dto.transfer.TransferResponse;
import com.securebank.entity.Account;
import com.securebank.entity.HeldTransfer;
import com.securebank.entity.Payee;
import com.securebank.entity.RiskAssessment;
import com.securebank.entity.Transaction;
import com.securebank.entity.TriggeredRule;
import com.securebank.entity.User;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.exception.AccountNotActiveException;
import com.securebank.exception.AccountNotFoundException;
import com.securebank.exception.BusinessException;
import com.securebank.exception.DailyLimitExceededException;
import com.securebank.exception.InsufficientBalanceException;
import com.securebank.exception.InvalidOperationException;
import com.securebank.exception.InvalidTransferException;
import com.securebank.exception.PayeeRequiredException;
import com.securebank.exception.ResourceNotFoundException;
import com.securebank.exception.UnauthorizedAccessException;
import com.securebank.fraud.HoldProcessor;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RiskEngine;
import com.securebank.fraud.RiskResult;
import com.securebank.fraud.RuleResult;
import com.securebank.fraud.ScamShieldMessages;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.PayeeRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.service.TransferService;
import com.securebank.service.support.RiskViewMapper;
import com.securebank.service.support.TransactionRecorder;
import com.securebank.service.support.UserResolver;
import com.securebank.util.MaskingUtils;
import com.securebank.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * The transfer pipeline:
 * <ol>
 *     <li>ownership, payee and account-state checks</li>
 *     <li>block outright if the receiver is a confirmed mule</li>
 *     <li>balance and daily-limit checks</li>
 *     <li>Scam Shield risk assessment, <b>before any money moves</b></li>
 *     <li>LOW: complete. MEDIUM: wait for step-up confirmation. HIGH: reserve funds and hold.</li>
 * </ol>
 * Debit and credit happen in one {@code @Transactional} unit; {@code @Version} on Account turns
 * concurrent writes into a clean 409 instead of a lost update.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TransferServiceImpl implements TransferService {

    private static final List<TransactionStatus> COUNTS_TOWARDS_LIMIT = List.of(TransactionStatus.SUCCESS, TransactionStatus.HELD);

    private final UserResolver userResolver;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final PayeeRepository payeeRepository;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final HeldTransferRepository heldTransferRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final RiskEngine riskEngine;
    private final HoldProcessor holdProcessor;
    private final TransactionRecorder transactionRecorder;
    private final RiskViewMapper riskViewMapper;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Override
    @Transactional
    public TransferResponse transfer(TransferRequest request, String email) {
        User user = userResolver.require(email);
        BigDecimal amount = MoneyUtils.scale(request.amount());
        String description = request.description() == null ? null : request.description().trim();

        Account from = accountRepository.findByAccountNumber(request.fromAccountNumber())
                .orElseThrow(() -> new AccountNotFoundException("The account you are sending from was not found"));
        if (!from.getOwner().getId().equals(user.getId())) {
            auditService.log(email, AuditAction.UNAUTHORIZED_ACCESS, "Account", from.getId(),
                    "Attempted transfer from an account the user does not own");
            throw new UnauthorizedAccessException("You can only send money from your own accounts");
        }

        if (request.fromAccountNumber().equals(request.toAccountNumber())) {
            fail(user, from, null, amount, description,
                    new InvalidTransferException("You can't transfer money to the same account"));
        }

        Account to = accountRepository.findByAccountNumber(request.toAccountNumber())
                .orElseThrow(() -> new AccountNotFoundException("No SecureBank account exists with that number"));

        boolean ownReceiver = to.getOwner().getId().equals(user.getId());
        Payee payee = null;
        if (!ownReceiver) {
            payee = payeeRepository.findByOwnerIdAndPayeeAccountNumber(user.getId(), to.getAccountNumber())
                    .orElseThrow(() -> new PayeeRequiredException(
                            "Add this account as a payee and confirm the holder's name before sending money"));
        }

        Instant now = clock.instant();
        RiskContext context = new RiskContext(user, from, to, payee, amount, now);

        if (accountFlagRepository.existsByAccountNumberAndStatus(to.getAccountNumber(), FlagStatus.CONFIRMED)) {
            return block(user, from, to, amount, description, context);
        }

        validateFunds(user, from, to, amount, description);

        RiskResult risk = riskEngine.assess(context);
        Transaction tx = transactionRepository.save(Transaction.builder()
                .referenceId(UUID.randomUUID().toString())
                .fromAccount(from)
                .toAccount(to)
                .amount(amount)
                .type(TransactionType.TRANSFER)
                .status(TransactionStatus.PENDING)
                .description(description)
                .initiatedBy(user)
                .timestamp(now)
                .build());

        return switch (risk.level()) {
            case LOW -> complete(tx, payee, risk, email);
            case MEDIUM -> awaitConfirmation(tx, risk, email);
            case HIGH -> hold(tx, risk, email);
        };
    }

    @Override
    @Transactional
    public TransferResponse confirm(String referenceId, String email) {
        User user = userResolver.require(email);
        Transaction tx = requireOwnTransaction(referenceId, user);
        RiskAssessment ra = requireAssessment(tx);

        if (tx.getStatus() != TransactionStatus.PENDING || ra.getDecision() != RiskDecision.PENDING_CONFIRMATION) {
            throw new InvalidOperationException("This transfer is not waiting for confirmation");
        }
        Instant deadline = confirmBy(tx);
        if (clock.instant().isAfter(deadline)) {
            throw new InvalidOperationException("The confirmation window has passed. Please start the transfer again.");
        }

        Account from = tx.getFromAccount();
        Account to = tx.getToAccount();
        if (accountFlagRepository.existsByAccountNumberAndStatus(to.getAccountNumber(), FlagStatus.CONFIRMED)) {
            throw new AccountNotActiveException("The receiving account has been blocked by SecureBank's fraud team");
        }
        requireActive(from, to);
        requireBalance(from, tx.getAmount());
        requireWithinDailyLimit(user, tx.getAmount());

        executeMoneyMovement(tx, from, to);
        ra.setDecision(RiskDecision.CONFIRMED_BY_USER);
        holdProcessor.markPayeePaid(user, to.getAccountNumber(), clock.instant());

        auditService.log(email, AuditAction.TRANSFER_CONFIRMED, "Transaction", tx.getReferenceId(),
                "Medium-risk transfer of " + MoneyUtils.formatInr(tx.getAmount()) + " confirmed by customer (score "
                        + ra.getRiskScore() + ")");
        return toResponse(tx, ra, null, TransferOutcome.COMPLETED, "Transfer completed after your confirmation.");
    }

    @Override
    @Transactional
    public TransferResponse cancel(String referenceId, String email) {
        User user = userResolver.require(email);
        Transaction tx = requireOwnTransaction(referenceId, user);
        RiskAssessment ra = requireAssessment(tx);

        if (tx.getStatus() == TransactionStatus.PENDING) {
            tx.setStatus(TransactionStatus.CANCELLED);
            tx.setCompletedAt(clock.instant());
            tx.setFailureReason("Cancelled by customer at the Scam Shield warning");
            ra.setDecision(RiskDecision.CANCELLED_BY_USER);
            auditService.log(email, AuditAction.TRANSFER_CANCELLED, "Transaction", tx.getReferenceId(),
                    "Customer cancelled a medium-risk transfer of " + MoneyUtils.formatInr(tx.getAmount()));
            return toResponse(tx, ra, null, TransferOutcome.CANCELLED,
                    "Transfer cancelled. No money left your account.");
        }

        if (tx.getStatus() == TransactionStatus.HELD) {
            HeldTransfer hold = heldTransferRepository.findByTransactionId(tx.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Hold not found"));
            holdProcessor.refund(hold, HoldStatus.CANCELLED, RiskDecision.CANCELLED_BY_USER, email,
                    "Cancelled by customer during the cooling-off period");
            return toResponse(tx, ra, hold, TransferOutcome.CANCELLED,
                    "Payment cancelled. " + MoneyUtils.formatInr(tx.getAmount()) + " is back in your account.");
        }

        throw new InvalidOperationException("This transfer can no longer be cancelled");
    }

    @Override
    @Transactional(readOnly = true)
    public TransferResponse get(String referenceId, String email) {
        User user = userResolver.require(email);
        Transaction tx = requireOwnTransaction(referenceId, user);
        RiskAssessment ra = riskAssessmentRepository.findByTransactionId(tx.getId()).orElse(null);
        HeldTransfer hold = heldTransferRepository.findByTransactionId(tx.getId()).orElse(null);
        return toResponse(tx, ra, hold, outcomeOf(tx, ra), null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<HeldTransferDto> getMyActiveHolds(String email) {
        User user = userResolver.require(email);
        return heldTransferRepository.findByUserAndStatus(user.getId(), HoldStatus.HELD).stream()
                .map(h -> riskViewMapper.toHeldDto(h, false))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public TransferLimitsDto getLimits(String email) {
        User user = userResolver.require(email);
        BigDecimal limit = properties.getTransfer().getDailyLimit();
        BigDecimal used = usedToday(user);
        return new TransferLimitsDto(limit, used, limit.subtract(used).max(BigDecimal.ZERO));
    }

    // ------------------------------------------------------------------ decisions

    private TransferResponse complete(Transaction tx, Payee payee, RiskResult risk, String email) {
        executeMoneyMovement(tx, tx.getFromAccount(), tx.getToAccount());
        RiskAssessment ra = saveAssessment(tx, risk, RiskDecision.ALLOWED);
        if (payee != null && payee.getFirstTransferAt() == null) {
            payee.setFirstTransferAt(tx.getCompletedAt());
        }
        auditService.log(email, AuditAction.TRANSFER_COMPLETED, "Transaction", tx.getReferenceId(),
                MoneyUtils.formatInr(tx.getAmount()) + " to " + MaskingUtils.maskAccountNumber(tx.getToAccount().getAccountNumber())
                        + " (risk " + risk.score() + ")");
        return toResponse(tx, ra, null, TransferOutcome.COMPLETED, "Transfer successful.");
    }

    private TransferResponse awaitConfirmation(Transaction tx, RiskResult risk, String email) {
        RiskAssessment ra = saveAssessment(tx, risk, RiskDecision.PENDING_CONFIRMATION);
        auditService.log(email, AuditAction.TRANSFER_PENDING_CONFIRMATION, "Transaction", tx.getReferenceId(),
                "Medium risk (score " + risk.score() + "): " + codes(risk));
        return toResponse(tx, ra, null, TransferOutcome.CONFIRMATION_REQUIRED,
                "This payment looks unusual. Please review the reasons before you confirm.");
    }

    private TransferResponse hold(Transaction tx, RiskResult risk, String email) {
        Instant now = clock.instant();
        tx.getFromAccount().reserve(tx.getAmount());
        tx.setStatus(TransactionStatus.HELD);
        RiskAssessment ra = saveAssessment(tx, risk, RiskDecision.HELD);
        HeldTransfer hold = heldTransferRepository.save(HeldTransfer.builder()
                .transaction(tx)
                .riskAssessment(ra)
                .heldAt(now)
                .holdUntil(now.plus(Duration.ofMinutes(properties.getScamShield().getCoolingOffMinutes())))
                .status(HoldStatus.HELD)
                .build());
        auditService.log(email, AuditAction.TRANSFER_HELD, "Transaction", tx.getReferenceId(),
                "High risk (score " + risk.score() + "), held until " + hold.getHoldUntil() + ": " + codes(risk));
        return toResponse(tx, ra, hold, TransferOutcome.HELD,
                "We've paused this payment for " + properties.getScamShield().getCoolingOffMinutes()
                        + " minutes to protect you.");
    }

    private TransferResponse block(User user, Account from, Account to, BigDecimal amount, String description,
                                   RiskContext context) {
        RiskResult risk = riskEngine.assess(context);
        List<RuleResult> rules = new ArrayList<>();
        rules.add(RuleResult.triggered(ScamShieldMessages.CONFIRMED_MULE, RiskEngine.MAX_SCORE,
                "SecureBank's fraud team has confirmed this account is used to receive scam money."));
        rules.addAll(risk.triggeredRules());
        RiskResult blocked = new RiskResult(RiskEngine.MAX_SCORE, RiskLevel.HIGH, rules);

        Instant now = clock.instant();
        Transaction tx = transactionRepository.save(Transaction.builder()
                .referenceId(UUID.randomUUID().toString())
                .fromAccount(from)
                .toAccount(to)
                .amount(amount)
                .type(TransactionType.TRANSFER)
                .status(TransactionStatus.FAILED)
                .description(description)
                .failureReason("Blocked by Scam Shield: receiver is a confirmed scam account")
                .initiatedBy(user)
                .timestamp(now)
                .completedAt(now)
                .build());
        RiskAssessment ra = saveAssessment(tx, blocked, RiskDecision.BLOCKED);
        auditService.log(user.getEmail(), AuditAction.TRANSFER_BLOCKED, "Transaction", tx.getReferenceId(),
                "Blocked transfer of " + MoneyUtils.formatInr(amount) + " to confirmed mule "
                        + MaskingUtils.maskAccountNumber(to.getAccountNumber()));
        return toResponse(tx, ra, null, TransferOutcome.BLOCKED,
                "This payment was blocked. The receiving account has been confirmed as a scam account.");
    }

    // ------------------------------------------------------------------ validation

    private void validateFunds(User user, Account from, Account to, BigDecimal amount, String description) {
        try {
            requireActive(from, to);
            requireBalance(from, amount);
            requireWithinDailyLimit(user, amount);
        } catch (BusinessException ex) {
            fail(user, from, to, amount, description, ex);
        }
    }

    private void requireActive(Account from, Account to) {
        if (!from.isActive()) {
            throw new AccountNotActiveException("Your account " + MaskingUtils.maskAccountNumber(from.getAccountNumber())
                    + " is " + from.getStatus().name().toLowerCase() + " and cannot send money");
        }
        if (!to.isActive()) {
            throw new AccountNotActiveException("The receiving account cannot accept money right now");
        }
    }

    private void requireBalance(Account from, BigDecimal amount) {
        if (from.getBalance().compareTo(amount) < 0) {
            throw new InsufficientBalanceException("Insufficient balance in account "
                    + MaskingUtils.maskAccountNumber(from.getAccountNumber()) + ". Available: "
                    + MoneyUtils.formatInr(from.getBalance()));
        }
    }

    private void requireWithinDailyLimit(User user, BigDecimal amount) {
        BigDecimal limit = properties.getTransfer().getDailyLimit();
        BigDecimal usedToday = usedToday(user);
        if (usedToday.add(amount).compareTo(limit) > 0) {
            BigDecimal remaining = limit.subtract(usedToday).max(BigDecimal.ZERO);
            throw new DailyLimitExceededException("This exceeds your daily transfer limit of " + MoneyUtils.formatInr(limit)
                    + ". You can send up to " + MoneyUtils.formatInr(remaining) + " more today.");
        }
    }

    private BigDecimal usedToday(User user) {
        List<Long> accountIds = accountRepository.findByOwnerIdOrderByCreatedAtAsc(user.getId()).stream()
                .map(Account::getId).toList();
        if (accountIds.isEmpty()) {
            return BigDecimal.ZERO;
        }
        return transactionRepository.sumOutgoingSince(accountIds, COUNTS_TOWARDS_LIMIT, startOfToday());
    }

    /** Records the failed attempt in its own transaction, then rethrows so this transaction rolls back. */
    private void fail(User user, Account from, Account to, BigDecimal amount, String description, BusinessException ex) {
        transactionRecorder.recordFailedTransfer(user.getId(), user.getEmail(), from.getId(),
                to == null ? null : to.getId(), amount, description, ex.getMessage());
        throw ex;
    }

    // ------------------------------------------------------------------ helpers

    private void executeMoneyMovement(Transaction tx, Account from, Account to) {
        from.debit(tx.getAmount());
        to.credit(tx.getAmount());
        tx.setStatus(TransactionStatus.SUCCESS);
        tx.setCompletedAt(clock.instant());
    }

    private RiskAssessment saveAssessment(Transaction tx, RiskResult risk, RiskDecision decision) {
        List<TriggeredRule> rules = risk.triggeredRules().stream()
                .map(r -> new TriggeredRule(r.code(), r.score(), r.reason()))
                .toList();
        return riskAssessmentRepository.save(RiskAssessment.builder()
                .transaction(tx)
                .riskScore(risk.score())
                .riskLevel(risk.level())
                .triggeredRules(new ArrayList<>(rules))
                .decision(decision)
                .createdAt(clock.instant())
                .build());
    }

    private Transaction requireOwnTransaction(String referenceId, User user) {
        Transaction tx = transactionRepository.findByReferenceId(referenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Transfer not found"));
        if (tx.getInitiatedBy() == null || !tx.getInitiatedBy().getId().equals(user.getId())) {
            throw new UnauthorizedAccessException("You can only view or change your own transfers");
        }
        return tx;
    }

    private RiskAssessment requireAssessment(Transaction tx) {
        return riskAssessmentRepository.findByTransactionId(tx.getId())
                .orElseThrow(() -> new InvalidOperationException("This transfer has no Scam Shield assessment"));
    }

    private Instant confirmBy(Transaction tx) {
        return tx.getTimestamp().plus(Duration.ofMinutes(properties.getScamShield().getConfirmationWindowMinutes()));
    }

    private Instant startOfToday() {
        ZoneId zone = ZoneId.of(properties.getTransfer().getZoneId());
        return LocalDate.now(clock.withZone(zone)).atStartOfDay(zone).toInstant();
    }

    private static String codes(RiskResult risk) {
        return String.join(", ", risk.triggeredRules().stream().map(RuleResult::code).toList());
    }

    private TransferOutcome outcomeOf(Transaction tx, RiskAssessment ra) {
        if (ra != null && ra.getDecision() == RiskDecision.BLOCKED && tx.getStatus() == TransactionStatus.FAILED) {
            return TransferOutcome.BLOCKED;
        }
        return switch (tx.getStatus()) {
            case SUCCESS -> TransferOutcome.COMPLETED;
            case PENDING -> TransferOutcome.CONFIRMATION_REQUIRED;
            case HELD -> TransferOutcome.HELD;
            case CANCELLED -> TransferOutcome.CANCELLED;
            case FAILED -> TransferOutcome.FAILED;
        };
    }

    private TransferResponse toResponse(Transaction tx, RiskAssessment ra, HeldTransfer hold,
                                        TransferOutcome outcome, String message) {
        boolean showTips = outcome == TransferOutcome.CONFIRMATION_REQUIRED || outcome == TransferOutcome.HELD
                || outcome == TransferOutcome.BLOCKED;
        return new TransferResponse(
                outcome,
                tx.getReferenceId(),
                tx.getStatus(),
                tx.getAmount(),
                MaskingUtils.maskAccountNumber(tx.getFromAccount().getAccountNumber()),
                MaskingUtils.maskAccountNumber(tx.getToAccount().getAccountNumber()),
                MaskingUtils.maskName(tx.getToAccount().getOwner().getFullName()),
                tx.getDescription(),
                tx.getTimestamp(),
                message != null ? message : tx.getFailureReason(),
                riskViewMapper.toDto(ra),
                hold == null ? null : hold.getHoldUntil(),
                outcome == TransferOutcome.CONFIRMATION_REQUIRED ? confirmBy(tx) : null,
                hold == null ? null : properties.getScamShield().getCoolingOffMinutes(),
                showTips ? ScamShieldMessages.SAFETY_TIPS : null);
    }
}
