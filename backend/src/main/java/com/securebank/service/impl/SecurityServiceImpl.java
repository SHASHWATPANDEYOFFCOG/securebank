package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.dto.account.AccountDto;
import com.securebank.dto.common.MessageResponse;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.security.ChangePasswordRequest;
import com.securebank.dto.security.PanicFreezeResponse;
import com.securebank.dto.security.SecurityEventDto;
import com.securebank.dto.security.SecurityStatusDto;
import com.securebank.dto.security.UnfreezeRequest;
import com.securebank.dto.security.UnfreezeResponse;
import com.securebank.entity.Account;
import com.securebank.entity.HeldTransfer;
import com.securebank.entity.Transaction;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.FreezeReason;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.exception.InvalidOperationException;
import com.securebank.exception.InvalidPasswordException;
import com.securebank.fraud.HoldProcessor;
import com.securebank.fraud.ScamShieldMessages;
import com.securebank.mapper.AccountMapper;
import com.securebank.mapper.AuditLogMapper;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.AuditLogRepository;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.service.SecurityService;
import com.securebank.service.support.UserResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class SecurityServiceImpl implements SecurityService {

    private static final List<String> LOGIN_ACTIONS = List.of(AuditAction.LOGIN_SUCCESS.name(), AuditAction.LOGIN_FAILED.name());

    private final UserResolver userResolver;
    private final AccountRepository accountRepository;
    private final HeldTransferRepository heldTransferRepository;
    private final TransactionRepository transactionRepository;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final AuditLogRepository auditLogRepository;
    private final HoldProcessor holdProcessor;
    private final PasswordEncoder passwordEncoder;
    private final AccountMapper accountMapper;
    private final AuditLogMapper auditLogMapper;
    private final AuditService auditService;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public SecurityStatusDto getStatus(String email) {
        User user = userResolver.require(email);
        List<Account> accounts = accountRepository.findByOwnerIdOrderByCreatedAtAsc(user.getId());
        int active = (int) accounts.stream().filter(Account::isActive).count();
        int frozen = (int) accounts.stream().filter(a -> a.getStatus() == AccountStatus.FROZEN).count();
        long holds = heldTransferRepository.findByUserAndStatus(user.getId(), HoldStatus.HELD).size();
        long pending = transactionRepository.countByInitiatedByIdAndStatus(user.getId(), TransactionStatus.PENDING);

        List<String> warnings = new ArrayList<>();
        if (user.getPanicFrozenAt() != null) {
            warnings.add("Panic Freeze is on. No money can leave your accounts until you lift it.");
        }
        accounts.stream()
                .filter(a -> a.getFreezeReason() == FreezeReason.ADMIN || a.getFreezeReason() == FreezeReason.FRAUD_CONFIRMED)
                .forEach(a -> warnings.add("Account " + accountMapper.toDto(a).maskedAccountNumber()
                        + " has been frozen by SecureBank. Contact support to restore it."));
        if (user.getPasswordChangedAt() != null
                && Duration.between(user.getPasswordChangedAt(), clock.instant()).toHours() < 24) {
            warnings.add("Your password was changed in the last 24 hours, so Scam Shield is checking transfers more closely.");
        }
        if (holds > 0) {
            warnings.add(holds + " payment(s) are paused in a cooling-off hold. Cancel them if someone pressured you.");
        }
        if (pending > 0) {
            warnings.add(pending + " payment(s) are waiting for your confirmation.");
        }

        List<SecurityEventDto> logins = auditLogRepository
                .findTop5ByUserEmailIgnoreCaseAndActionInOrderByTimestampDesc(email, LOGIN_ACTIONS).stream()
                .map(auditLogMapper::toSecurityEvent)
                .toList();
        List<AccountDto> accountDtos = accounts.stream().map(accountMapper::toDto).toList();

        return new SecurityStatusDto(true, user.getPanicFrozenAt() != null, user.getPanicFrozenAt(),
                accounts.size(), active, frozen, accountDtos, user.getPasswordChangedAt(), holds, pending,
                logins, warnings);
    }

    @Override
    @Transactional
    public PanicFreezeResponse panicFreeze(String email) {
        User user = userResolver.require(email);
        Instant now = clock.instant();

        int frozen = 0;
        for (Account account : accountRepository.findByOwnerIdAndStatus(user.getId(), AccountStatus.ACTIVE)) {
            account.setStatus(AccountStatus.FROZEN);
            account.setFreezeReason(FreezeReason.PANIC);
            frozen++;
        }

        List<HeldTransfer> holds = heldTransferRepository.findByUserAndStatus(user.getId(), HoldStatus.HELD);
        for (HeldTransfer hold : holds) {
            holdProcessor.refund(hold, HoldStatus.CANCELLED, RiskDecision.CANCELLED_BY_USER, email,
                    "Cancelled by Panic Freeze");
        }

        List<Transaction> pending = transactionRepository.findByInitiatedByIdAndStatus(user.getId(), TransactionStatus.PENDING);
        for (Transaction tx : pending) {
            tx.setStatus(TransactionStatus.CANCELLED);
            tx.setCompletedAt(now);
            tx.setFailureReason("Cancelled by Panic Freeze");
            riskAssessmentRepository.findByTransactionId(tx.getId())
                    .ifPresent(ra -> ra.setDecision(RiskDecision.CANCELLED_BY_USER));
        }

        user.setPanicFrozenAt(now);
        auditService.log(email, AuditAction.PANIC_FREEZE, "User", user.getId(),
                "Froze " + frozen + " account(s), cancelled " + holds.size() + " hold(s) and " + pending.size()
                        + " pending transfer(s)");

        return new PanicFreezeResponse(frozen, holds.size(), pending.size(), now, ScamShieldMessages.HELPLINE,
                ScamShieldMessages.REPORTING_URL,
                "Your accounts are frozen. No money can leave them. If you have lost money, call 1930 now and report it at cybercrime.gov.in.");
    }

    @Override
    @Transactional
    public UnfreezeResponse unfreeze(UnfreezeRequest request, String email) {
        User user = userResolver.require(email);
        if (!passwordEncoder.matches(request.password(), user.getPassword())) {
            auditService.log(email, AuditAction.LOGIN_FAILED, "User", user.getId(), "Wrong password while lifting Panic Freeze");
            throw new InvalidPasswordException("That password is incorrect");
        }
        if (user.getPanicFrozenAt() == null) {
            throw new InvalidOperationException("Panic Freeze is not active");
        }

        int unfrozen = 0;
        int stillFrozen = 0;
        for (Account account : accountRepository.findByOwnerIdOrderByCreatedAtAsc(user.getId())) {
            if (account.getStatus() != AccountStatus.FROZEN) {
                continue;
            }
            if (account.getFreezeReason() == FreezeReason.PANIC) {
                account.setStatus(AccountStatus.ACTIVE);
                account.setFreezeReason(null);
                unfrozen++;
            } else {
                stillFrozen++;
            }
        }
        user.setPanicFrozenAt(null);
        auditService.log(email, AuditAction.PANIC_UNFREEZE, "User", user.getId(),
                "Lifted Panic Freeze on " + unfrozen + " account(s)");

        String message = stillFrozen == 0
                ? "Panic Freeze lifted. Your accounts are active again."
                : "Panic Freeze lifted. " + stillFrozen + " account(s) remain frozen by SecureBank; please contact support.";
        return new UnfreezeResponse(unfrozen, stillFrozen, message);
    }

    @Override
    @Transactional
    public MessageResponse changePassword(ChangePasswordRequest request, String email) {
        User user = userResolver.require(email);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPassword())) {
            throw new InvalidPasswordException("Your current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPassword())) {
            throw new InvalidPasswordException("Choose a password you haven't used for this account");
        }
        user.setPassword(passwordEncoder.encode(request.newPassword()));
        user.setPasswordChangedAt(clock.instant());
        auditService.log(email, AuditAction.PASSWORD_CHANGED, "User", user.getId(), "Password changed");
        return new MessageResponse("Password updated. For the next 24 hours Scam Shield will check your transfers more closely.");
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<SecurityEventDto> getEvents(String email, Pageable pageable) {
        Pageable page = PageRequest.of(pageable.getPageNumber(), Math.min(pageable.getPageSize(), 50),
                Sort.by(Sort.Direction.DESC, "timestamp"));
        return PageResponse.from(auditLogRepository.findByUserEmailIgnoreCase(email, page), auditLogMapper::toSecurityEvent);
    }
}
