package com.securebank.service.support;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.entity.Transaction;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.repository.UserRepository;
import com.securebank.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.UUID;

/**
 * Records failed transfer attempts in their own transaction. The transfer's transaction rolls back
 * when validation fails, but the FAILED row and its audit entry must survive.
 */
@Component
@RequiredArgsConstructor
public class TransactionRecorder {

    private final TransactionRepository transactionRepository;
    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final Clock clock;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public String recordFailedTransfer(Long userId, String userEmail, Long fromAccountId, Long toAccountId,
                                       BigDecimal amount, String description, String reason) {
        Transaction tx = transactionRepository.save(Transaction.builder()
                .referenceId(UUID.randomUUID().toString())
                .fromAccount(fromAccountId == null ? null : accountRepository.getReferenceById(fromAccountId))
                .toAccount(toAccountId == null ? null : accountRepository.getReferenceById(toAccountId))
                .amount(MoneyUtils.scale(amount))
                .type(TransactionType.TRANSFER)
                .status(TransactionStatus.FAILED)
                .description(description)
                .failureReason(reason)
                .initiatedBy(userRepository.getReferenceById(userId))
                .timestamp(clock.instant())
                .completedAt(clock.instant())
                .build());
        auditService.log(userEmail, AuditAction.TRANSFER_FAILED, "Transaction", tx.getReferenceId(),
                reason + " (" + MoneyUtils.formatInr(amount) + ")");
        return tx.getReferenceId();
    }
}
