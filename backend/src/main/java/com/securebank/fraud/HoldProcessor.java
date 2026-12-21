package com.securebank.fraud;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.entity.Account;
import com.securebank.entity.HeldTransfer;
import com.securebank.entity.Transaction;
import com.securebank.entity.User;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.exception.InvalidOperationException;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.PayeeRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Moves held money: releases a hold to the receiver when its cooling-off window ends, or returns
 * the reserved funds to the sender when the hold is cancelled or rejected.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class HoldProcessor {

    private static final String SYSTEM = "system";

    private final HeldTransferRepository heldTransferRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final PayeeRepository payeeRepository;
    private final TransactionRepository transactionRepository;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    /**
     * Releases one expired hold. Runs in its own transaction so a failure on one hold
     * (for example an optimistic-lock conflict) does not affect the others.
     *
     * @return true if money was sent to the receiver
     */
    @Transactional
    public boolean releaseIfDue(Long holdId) {
        HeldTransfer hold = heldTransferRepository.findById(holdId).orElse(null);
        Instant now = clock.instant();
        if (hold == null || hold.getStatus() != HoldStatus.HELD || hold.getHoldUntil().isAfter(now)) {
            return false;
        }

        Transaction tx = hold.getTransaction();
        Account from = tx.getFromAccount();
        Account to = tx.getToAccount();

        if (!to.isActive() || accountFlagRepository.existsByAccountNumberAndStatus(to.getAccountNumber(), FlagStatus.CONFIRMED)) {
            refund(hold, HoldStatus.CANCELLED, RiskDecision.BLOCKED, SYSTEM,
                    "Receiver account was frozen during the cooling-off period; funds returned");
            return false;
        }
        if (!from.isActive()) {
            refund(hold, HoldStatus.CANCELLED, RiskDecision.BLOCKED, SYSTEM,
                    "Sender account was frozen during the cooling-off period; funds returned");
            return false;
        }

        from.consumeReservation(tx.getAmount());
        to.credit(tx.getAmount());
        tx.setStatus(TransactionStatus.SUCCESS);
        tx.setCompletedAt(now);
        hold.setStatus(HoldStatus.RELEASED);
        hold.setResolvedAt(now);
        hold.setResolvedBy(SYSTEM);
        hold.setResolutionNote("Cooling-off period ended without cancellation");
        markPayeePaid(tx.getInitiatedBy(), to.getAccountNumber(), now);

        auditService.log(SYSTEM, AuditAction.HOLD_RELEASED, "Transaction", tx.getReferenceId(),
                "Released " + MoneyUtils.formatInr(tx.getAmount()) + " after cooling-off");
        log.info("Released hold {} ({})", hold.getId(), tx.getReferenceId());
        return true;
    }

    /** Returns reserved funds to the sender and closes the hold. Joins the caller's transaction. */
    @Transactional
    public void refund(HeldTransfer hold, HoldStatus newStatus, RiskDecision decision, String actor, String note) {
        if (hold.getStatus() != HoldStatus.HELD) {
            throw new InvalidOperationException("This transfer is no longer on hold");
        }
        Instant now = clock.instant();
        Transaction tx = hold.getTransaction();
        tx.getFromAccount().releaseReservation(tx.getAmount());
        tx.setStatus(TransactionStatus.CANCELLED);
        tx.setCompletedAt(now);
        tx.setFailureReason(note);

        hold.setStatus(newStatus);
        hold.setResolvedAt(now);
        hold.setResolvedBy(actor);
        hold.setResolutionNote(note);
        hold.getRiskAssessment().setDecision(decision);

        AuditAction action = newStatus == HoldStatus.REJECTED_BY_ADMIN ? AuditAction.HOLD_REJECTED : AuditAction.TRANSFER_CANCELLED;
        auditService.log(actor, action, "Transaction", tx.getReferenceId(),
                note + " (" + MoneyUtils.formatInr(tx.getAmount()) + ")");
    }

    /** Medium-risk transfers that were never confirmed are closed after the confirmation window. */
    @Transactional
    public int expirePendingConfirmations() {
        Instant cutoff = clock.instant()
                .minus(Duration.ofMinutes(properties.getScamShield().getConfirmationWindowMinutes()));
        List<Transaction> stale = transactionRepository.findByStatusAndTimestampBefore(TransactionStatus.PENDING, cutoff);
        for (Transaction tx : stale) {
            tx.setStatus(TransactionStatus.CANCELLED);
            tx.setCompletedAt(clock.instant());
            tx.setFailureReason("Not confirmed within the confirmation window");
            riskAssessmentRepository.findByTransactionId(tx.getId())
                    .ifPresent(ra -> ra.setDecision(RiskDecision.EXPIRED));
            auditService.log(SYSTEM, AuditAction.TRANSFER_EXPIRED, "Transaction", tx.getReferenceId(),
                    "Medium-risk transfer expired without confirmation");
        }
        return stale.size();
    }

    public void markPayeePaid(User sender, String receiverAccountNumber, Instant when) {
        if (sender == null) {
            return;
        }
        payeeRepository.findByOwnerIdAndPayeeAccountNumber(sender.getId(), receiverAccountNumber)
                .filter(p -> p.getFirstTransferAt() == null)
                .ifPresent(p -> p.setFirstTransferAt(when));
    }
}
