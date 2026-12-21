package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.scam.ScamReportDto;
import com.securebank.dto.scam.ScamReportRequest;
import com.securebank.dto.scam.ScamReportResult;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.ScamReport;
import com.securebank.entity.User;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.exception.InvalidOperationException;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.ScamReportRepository;
import com.securebank.service.ScamReportService;
import com.securebank.service.support.UserResolver;
import com.securebank.util.MaskingUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.List;
import java.util.Optional;

/**
 * Community scam reporting. Reports from three or more <b>different</b> customers raise a
 * COMMUNITY_REPORTED flag, which makes the FLAGGED_RECEIVER rule fire on every transfer to that account.
 */
@Service
@RequiredArgsConstructor
public class ScamReportServiceImpl implements ScamReportService {

    private final ScamReportRepository scamReportRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final AccountRepository accountRepository;
    private final UserResolver userResolver;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Override
    @Transactional
    public ScamReportResult report(ScamReportRequest request, String email) {
        User user = userResolver.require(email);
        String accountNumber = request.accountNumber();
        accountRepository.findByAccountNumber(accountNumber)
                .filter(a -> a.getOwner().getId().equals(user.getId()))
                .ifPresent(a -> {
                    throw new InvalidOperationException("You can't report your own account");
                });

        ScamReport report = scamReportRepository.save(ScamReport.builder()
                .reportedAccountNumber(accountNumber)
                .reportedBy(user)
                .category(request.category())
                .description(request.description().trim())
                .createdAt(clock.instant())
                .build());
        auditService.log(email, AuditAction.SCAM_REPORTED, "ScamReport", report.getId(),
                request.category() + " report against " + MaskingUtils.maskAccountNumber(accountNumber));

        boolean flagged = updateCommunityFlag(accountNumber);
        String message = flagged
                ? "Thank you. This account is now flagged, so other customers will be warned before paying it."
                : "Thank you. Your report helps protect other customers. Our fraud team reviews every report.";
        return new ScamReportResult(toDto(report, false), flagged, message);
    }

    @Override
    @Transactional(readOnly = true)
    public List<ScamReportDto> getMyReports(String email) {
        User user = userResolver.require(email);
        return scamReportRepository.findByReportedByIdOrderByCreatedAtDesc(user.getId()).stream()
                .map(r -> toDto(r, false))
                .toList();
    }

    /** @return true if the account has an open or confirmed community flag after this report */
    private boolean updateCommunityFlag(String accountNumber) {
        long reporters = scamReportRepository.countDistinctReporters(accountNumber);
        Optional<AccountFlag> existing = accountFlagRepository.findFirstByAccountNumberAndFlagTypeAndStatusIn(
                accountNumber, FlagType.COMMUNITY_REPORTED, List.of(FlagStatus.OPEN, FlagStatus.CONFIRMED));
        if (existing.isPresent()) {
            existing.get().setReportCount((int) reporters);
            return true;
        }
        if (reporters < properties.getScamShield().getCommunityReportThreshold()) {
            return false;
        }
        AccountFlag flag = accountFlagRepository.save(AccountFlag.builder()
                .accountNumber(accountNumber)
                .flagType(FlagType.COMMUNITY_REPORTED)
                .reportCount((int) reporters)
                .reason("Reported as a scam by " + reporters + " different customers")
                .flaggedAt(clock.instant())
                .status(FlagStatus.OPEN)
                .build());
        auditService.log("system", AuditAction.ACCOUNT_FLAGGED, "AccountFlag", flag.getId(),
                "COMMUNITY_REPORTED: " + MaskingUtils.maskAccountNumber(accountNumber) + " (" + reporters + " reporters)");
        return true;
    }

    static ScamReportDto toDto(ScamReport r, boolean adminView) {
        return new ScamReportDto(
                r.getId(),
                String.format("SR-%06d", r.getId()),
                MaskingUtils.maskAccountNumber(r.getReportedAccountNumber()),
                r.getCategory(),
                r.getDescription(),
                r.getCreatedAt(),
                adminView ? r.getReportedBy().getFullName() : null,
                adminView ? r.getReportedBy().getEmail() : null);
    }
}
