package com.securebank.fraud;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.admin.MuleDetectionResult;
import com.securebank.entity.Account;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.Transaction;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.util.MoneyUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/**
 * Finds money-mule behaviour: an account that receives money from many different senders in a day
 * ("fan-in") and then sends most of it onward within a couple of hours ("fast-out").
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MuleDetectionService {

    private final TransactionRepository transactionRepository;
    private final AccountRepository accountRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Transactional
    public MuleDetectionResult detect() {
        SecureBankProperties.Mule cfg = properties.getScamShield().getMule();
        Instant now = clock.instant();
        Instant since = now.minus(Duration.ofHours(cfg.getInflowWindowHours()));

        List<Long> candidates = transactionRepository.findFanInCandidates(since, cfg.getMinUniqueSenders());
        int newFlags = 0;
        for (Long accountId : candidates) {
            Optional<Account> account = accountRepository.findById(accountId);
            if (account.isEmpty() || alreadyFlagged(account.get().getAccountNumber())) {
                continue;
            }
            Optional<String> evidence = evaluate(account.get(), since, cfg);
            if (evidence.isPresent()) {
                accountFlagRepository.save(AccountFlag.builder()
                        .accountNumber(account.get().getAccountNumber())
                        .flagType(FlagType.SUSPECTED_MULE)
                        .reportCount(0)
                        .reason(evidence.get())
                        .flaggedAt(now)
                        .status(FlagStatus.OPEN)
                        .build());
                auditService.log("system", AuditAction.ACCOUNT_FLAGGED, "Account", account.get().getAccountNumber(),
                        "SUSPECTED_MULE: " + evidence.get());
                newFlags++;
            }
        }
        if (newFlags > 0) {
            log.warn("Mule detection flagged {} new account(s)", newFlags);
        }
        return new MuleDetectionResult(candidates.size(), newFlags, now);
    }

    /** Returns a plain-language explanation if the account matches the fan-in / fast-out pattern. */
    Optional<String> evaluate(Account account, Instant since, SecureBankProperties.Mule cfg) {
        List<Transaction> inflows = transactionRepository.findCompletedInflows(account.getId(), since);
        long senders = inflows.stream().map(t -> t.getFromAccount().getId()).distinct().count();
        if (senders < cfg.getMinUniqueSenders()) {
            return Optional.empty();
        }

        BigDecimal totalIn = inflows.stream().map(Transaction::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (totalIn.signum() == 0) {
            return Optional.empty();
        }
        Instant firstIn = inflows.get(0).getTimestamp();
        Instant lastIn = inflows.get(inflows.size() - 1).getTimestamp();
        BigDecimal totalOut = transactionRepository.sumCompletedOutflowsBetween(account.getId(), firstIn,
                lastIn.plus(Duration.ofHours(cfg.getOutflowWindowHours())));

        BigDecimal percentOut = totalOut.multiply(BigDecimal.valueOf(100)).divide(totalIn, 0, RoundingMode.HALF_UP);
        if (percentOut.intValue() < cfg.getOutflowPercent()) {
            return Optional.empty();
        }
        return Optional.of(String.format(
                "Received %s from %d different senders within %d hours and sent out %s (%s%%) within %d hours of the last deposit.",
                MoneyUtils.formatInr(totalIn), senders, cfg.getInflowWindowHours(),
                MoneyUtils.formatInr(totalOut), percentOut.toPlainString(), cfg.getOutflowWindowHours()));
    }

    private boolean alreadyFlagged(String accountNumber) {
        return accountFlagRepository.findFirstByAccountNumberAndFlagTypeAndStatusIn(accountNumber,
                FlagType.SUSPECTED_MULE, List.of(FlagStatus.OPEN, FlagStatus.CONFIRMED)).isPresent();
    }
}
