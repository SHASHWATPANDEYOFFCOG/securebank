package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.admin.CategoryCountDto;
import com.securebank.dto.admin.DailyHoldCountDto;
import com.securebank.dto.admin.FraudStatsDto;
import com.securebank.dto.admin.MuleDetectionResult;
import com.securebank.dto.admin.RuleCountDto;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.scam.AccountFlagDto;
import com.securebank.dto.scam.FlagReviewRequest;
import com.securebank.dto.scam.ScamReportDto;
import com.securebank.dto.transfer.HeldTransferDto;
import com.securebank.entity.Account;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.HeldTransfer;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.entity.enums.FreezeReason;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;
import com.securebank.exception.InvalidOperationException;
import com.securebank.exception.ResourceNotFoundException;
import com.securebank.fraud.HoldProcessor;
import com.securebank.fraud.MuleDetectionService;
import com.securebank.fraud.RiskEngine;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.repository.ScamReportRepository;
import com.securebank.service.FraudMonitoringService;
import com.securebank.service.support.RiskViewMapper;
import com.securebank.util.MaskingUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class FraudMonitoringServiceImpl implements FraudMonitoringService {

    private static final int TREND_DAYS = 7;

    private final RiskAssessmentRepository riskAssessmentRepository;
    private final HeldTransferRepository heldTransferRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final AccountRepository accountRepository;
    private final ScamReportRepository scamReportRepository;
    private final HoldProcessor holdProcessor;
    private final MuleDetectionService muleDetectionService;
    private final RiskViewMapper riskViewMapper;
    private final RiskEngine riskEngine;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Override
    @Transactional(readOnly = true)
    public FraudStatsDto getStats() {
        ZoneId zone = ZoneId.of(properties.getTransfer().getZoneId());
        LocalDate today = LocalDate.now(clock.withZone(zone));
        Instant startOfToday = today.atStartOfDay(zone).toInstant();
        Instant thirtyDaysAgo = clock.instant().minus(Duration.ofDays(30));

        Map<String, Long> distribution = new LinkedHashMap<>();
        for (RiskLevel level : RiskLevel.values()) {
            distribution.put(level.name(), 0L);
        }
        long assessed = 0;
        for (Object[] row : riskAssessmentRepository.countByLevelSince(thirtyDaysAgo)) {
            distribution.put(((RiskLevel) row[0]).name(), (Long) row[1]);
            assessed += (Long) row[1];
        }

        List<RuleCountDto> topRules = riskAssessmentRepository.countTriggeredRulesSince(thirtyDaysAgo).stream()
                .map(row -> new RuleCountDto((String) row[0], riskEngine.ruleName((String) row[0]), (Long) row[1]))
                .toList();

        List<CategoryCountDto> categories = scamReportRepository.countByCategory().stream()
                .map(row -> new CategoryCountDto(row[0].toString(), (Long) row[1]))
                .toList();

        return new FraudStatsDto(
                heldTransferRepository.countByHeldAtAfter(startOfToday),
                heldTransferRepository.countByStatus(HoldStatus.HELD),
                riskAssessmentRepository.countByDecisionIn(ScamShieldServiceImpl.PREVENTED),
                riskAssessmentRepository.countByDecisionInAndCreatedAtAfter(ScamShieldServiceImpl.PREVENTED, startOfToday),
                riskAssessmentRepository.sumAmountByDecisionIn(ScamShieldServiceImpl.PREVENTED),
                accountFlagRepository.countByStatus(FlagStatus.OPEN),
                accountFlagRepository.countByFlagTypeAndStatus(FlagType.SUSPECTED_MULE, FlagStatus.OPEN),
                accountFlagRepository.countByFlagTypeAndStatus(FlagType.COMMUNITY_REPORTED, FlagStatus.OPEN),
                assessed,
                distribution,
                topRules,
                holdTrend(today, zone),
                categories);
    }

    private List<DailyHoldCountDto> holdTrend(LocalDate today, ZoneId zone) {
        LocalDate first = today.minusDays(TREND_DAYS - 1L);
        Map<LocalDate, long[]> days = new LinkedHashMap<>();
        for (int i = 0; i < TREND_DAYS; i++) {
            days.put(first.plusDays(i), new long[3]);
        }
        for (HeldTransfer hold : heldTransferRepository.findByHeldAtAfter(first.atStartOfDay(zone).toInstant())) {
            long[] counts = days.get(LocalDate.ofInstant(hold.getHeldAt(), zone));
            if (counts == null) continue;
            counts[0]++;
            if (hold.getStatus() == HoldStatus.CANCELLED || hold.getStatus() == HoldStatus.REJECTED_BY_ADMIN) counts[1]++;
            if (hold.getStatus() == HoldStatus.RELEASED) counts[2]++;
        }
        List<DailyHoldCountDto> trend = new ArrayList<>();
        days.forEach((date, c) -> trend.add(new DailyHoldCountDto(date,
                date.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH), c[0], c[1], c[2])));
        return trend;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AccountFlagDto> getFlags(FlagStatus status, FlagType type, Pageable pageable) {
        return PageResponse.from(accountFlagRepository.search(status, type, page(pageable, "flaggedAt")), this::toFlagDto);
    }

    @Override
    @Transactional
    public AccountFlagDto reviewFlag(Long flagId, FlagReviewRequest request, String adminEmail) {
        AccountFlag flag = accountFlagRepository.findById(flagId)
                .orElseThrow(() -> new ResourceNotFoundException("Flag not found"));
        if (flag.getStatus() != FlagStatus.OPEN) {
            throw new InvalidOperationException("This flag has already been reviewed");
        }
        Instant now = clock.instant();
        flag.setReviewedBy(adminEmail);
        flag.setReviewedAt(now);
        flag.setReviewNote(request.note());

        if (request.action() == FlagReviewRequest.Action.DISMISS) {
            flag.setStatus(FlagStatus.DISMISSED);
            auditService.log(adminEmail, AuditAction.FLAG_DISMISSED, "AccountFlag", flagId,
                    flag.getFlagType() + " on " + MaskingUtils.maskAccountNumber(flag.getAccountNumber()) + " dismissed");
            return toFlagDto(flag);
        }

        flag.setStatus(FlagStatus.CONFIRMED);
        // Any other open flag on the same account is settled by this decision too.
        accountFlagRepository.findByAccountNumberAndStatus(flag.getAccountNumber(), FlagStatus.OPEN).forEach(other -> {
            other.setStatus(FlagStatus.CONFIRMED);
            other.setReviewedBy(adminEmail);
            other.setReviewedAt(now);
            other.setReviewNote("Confirmed together with flag #" + flagId);
        });

        accountRepository.findByAccountNumber(flag.getAccountNumber()).ifPresent(account -> {
            account.setStatus(AccountStatus.FROZEN);
            account.setFreezeReason(FreezeReason.FRAUD_CONFIRMED);
        });

        List<HeldTransfer> inFlight = heldTransferRepository.findByStatusAndReceiver(HoldStatus.HELD, flag.getAccountNumber());
        for (HeldTransfer hold : inFlight) {
            holdProcessor.refund(hold, HoldStatus.REJECTED_BY_ADMIN, RiskDecision.BLOCKED, adminEmail,
                    "Receiver confirmed as a scam account; funds returned to sender");
        }
        auditService.log(adminEmail, AuditAction.FLAG_CONFIRMED, "AccountFlag", flagId,
                flag.getFlagType() + " on " + MaskingUtils.maskAccountNumber(flag.getAccountNumber())
                        + " confirmed; account frozen; " + inFlight.size() + " held transfer(s) rejected");
        return toFlagDto(flag);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<HeldTransferDto> getHeldTransfers(HoldStatus status, Pageable pageable) {
        return PageResponse.from(heldTransferRepository.findByOptionalStatus(status, page(pageable, "heldAt")),
                h -> riskViewMapper.toHeldDto(h, true));
    }

    @Override
    @Transactional
    public HeldTransferDto rejectHeldTransfer(Long holdId, String note, String adminEmail) {
        HeldTransfer hold = heldTransferRepository.findById(holdId)
                .orElseThrow(() -> new ResourceNotFoundException("Held transfer not found"));
        String reason = note == null || note.isBlank() ? "Rejected by the fraud team; funds returned to sender" : note.trim();
        holdProcessor.refund(hold, HoldStatus.REJECTED_BY_ADMIN, RiskDecision.BLOCKED, adminEmail, reason);
        return riskViewMapper.toHeldDto(hold, true);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<ScamReportDto> getReports(String search, Pageable pageable) {
        String s = search == null || search.isBlank() ? null : search.trim();
        return PageResponse.from(scamReportRepository.search(s, page(pageable, "createdAt")),
                r -> ScamReportServiceImpl.toDto(r, true));
    }

    @Override
    public MuleDetectionResult runMuleDetection(String adminEmail) {
        MuleDetectionResult result = muleDetectionService.detect();
        auditService.log(adminEmail, AuditAction.MULE_DETECTION_RUN, "System", null,
                "Manual run: " + result.candidatesChecked() + " candidate(s), " + result.newFlags() + " new flag(s)");
        return result;
    }

    private AccountFlagDto toFlagDto(AccountFlag f) {
        Optional<Account> account = accountRepository.findByAccountNumber(f.getAccountNumber());
        return new AccountFlagDto(
                f.getId(),
                MaskingUtils.maskAccountNumber(f.getAccountNumber()),
                account.map(Account::getId).orElse(null),
                account.map(a -> MaskingUtils.maskName(a.getOwner().getFullName())).orElse(null),
                f.getFlagType(),
                f.getReportCount(),
                f.getReason(),
                f.getFlaggedAt(),
                f.getReviewedBy(),
                f.getReviewedAt(),
                f.getReviewNote(),
                f.getStatus());
    }

    private static Pageable page(Pageable pageable, String defaultSort) {
        Sort sort = pageable.getSort().isSorted() ? pageable.getSort() : Sort.by(Sort.Direction.DESC, defaultSort);
        return PageRequest.of(pageable.getPageNumber(), Math.min(Math.max(pageable.getPageSize(), 1), 100), sort);
    }
}
