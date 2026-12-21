package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.payee.AddPayeeRequest;
import com.securebank.dto.payee.PayeeDto;
import com.securebank.dto.payee.PayeeLookupResponse;
import com.securebank.entity.Account;
import com.securebank.entity.Payee;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.exception.AccountNotFoundException;
import com.securebank.exception.DuplicateResourceException;
import com.securebank.exception.InvalidOperationException;
import com.securebank.exception.ResourceNotFoundException;
import com.securebank.mapper.PayeeMapper;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.PayeeRepository;
import com.securebank.service.PayeeService;
import com.securebank.service.support.UserResolver;
import com.securebank.util.MaskingUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class PayeeServiceImpl implements PayeeService {

    private final PayeeRepository payeeRepository;
    private final AccountRepository accountRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final PayeeMapper payeeMapper;
    private final UserResolver userResolver;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public List<PayeeDto> getMyPayees(String email) {
        User user = userResolver.require(email);
        return payeeRepository.findByOwnerIdOrderByAddedAtDesc(user.getId()).stream()
                .map(this::toDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PayeeLookupResponse lookup(String accountNumber, String email) {
        User user = userResolver.require(email);
        Account account = requireAccount(accountNumber);
        boolean own = account.getOwner().getId().equals(user.getId());
        boolean saved = payeeRepository.existsByOwnerIdAndPayeeAccountNumber(user.getId(), accountNumber);
        boolean flagged = isFlagged(accountNumber);

        String warning = null;
        if (flagged) {
            warning = "Other SecureBank customers have reported this account for scams. Scam Shield will warn you or "
                    + "pause any payment to it.";
        } else if (account.getStatus() != AccountStatus.ACTIVE) {
            warning = "This account cannot receive money right now.";
        }
        return new PayeeLookupResponse(accountNumber, MaskingUtils.maskAccountNumber(accountNumber),
                MaskingUtils.maskName(account.getOwner().getFullName()), account.getAccountType(),
                own, saved, flagged, warning);
    }

    @Override
    @Transactional
    public PayeeDto addPayee(AddPayeeRequest request, String email) {
        User user = userResolver.require(email);
        Account account = requireAccount(request.accountNumber());
        if (account.getOwner().getId().equals(user.getId())) {
            throw new InvalidOperationException("This is one of your own accounts. You can transfer to it without adding a payee.");
        }
        if (account.getStatus() == AccountStatus.CLOSED) {
            throw new InvalidOperationException("This account is closed");
        }
        if (payeeRepository.existsByOwnerIdAndPayeeAccountNumber(user.getId(), request.accountNumber())) {
            throw new DuplicateResourceException("You have already saved this payee");
        }
        Payee payee = payeeRepository.save(Payee.builder()
                .owner(user)
                .payeeAccountNumber(request.accountNumber())
                .nickname(request.nickname().trim())
                .verifiedName(account.getOwner().getFullName())
                .addedAt(clock.instant())
                .build());
        auditService.log(email, AuditAction.PAYEE_ADDED, "Payee", payee.getId(),
                "Added payee " + MaskingUtils.maskAccountNumber(request.accountNumber())
                        + (isFlagged(request.accountNumber()) ? " (account is flagged)" : ""));
        return toDto(payee);
    }

    @Override
    @Transactional
    public void removePayee(Long payeeId, String email) {
        User user = userResolver.require(email);
        Payee payee = payeeRepository.findByIdAndOwnerId(payeeId, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Payee not found"));
        payeeRepository.delete(payee);
        auditService.log(email, AuditAction.PAYEE_REMOVED, "Payee", payeeId,
                "Removed payee " + MaskingUtils.maskAccountNumber(payee.getPayeeAccountNumber()));
    }

    private Account requireAccount(String accountNumber) {
        return accountRepository.findByAccountNumber(accountNumber)
                .orElseThrow(() -> new AccountNotFoundException("No SecureBank account exists with this number"));
    }

    private boolean isFlagged(String accountNumber) {
        return accountFlagRepository.existsByAccountNumberAndStatus(accountNumber, FlagStatus.OPEN)
                || accountFlagRepository.existsByAccountNumberAndStatus(accountNumber, FlagStatus.CONFIRMED);
    }

    private PayeeDto toDto(Payee payee) {
        Instant now = clock.instant();
        boolean isNew = payee.getFirstTransferAt() == null
                || Duration.between(payee.getAddedAt(), now).toHours() < properties.getScamShield().getRules().getNewPayeeHours();
        return payeeMapper.toDto(payee, isNew, isFlagged(payee.getPayeeAccountNumber()));
    }
}
