package com.securebank.service.support;

import com.securebank.dto.scamshield.RiskAssessmentSummaryDto;
import com.securebank.dto.transfer.HeldTransferDto;
import com.securebank.dto.transfer.RiskAssessmentDto;
import com.securebank.dto.transfer.TriggeredRuleDto;
import com.securebank.entity.HeldTransfer;
import com.securebank.entity.RiskAssessment;
import com.securebank.entity.Transaction;
import com.securebank.entity.TriggeredRule;
import com.securebank.fraud.RiskEngine;
import com.securebank.util.MaskingUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;

/** Turns stored risk assessments and holds into API views, adding human rule names. */
@Component
@RequiredArgsConstructor
public class RiskViewMapper {

    private final RiskEngine riskEngine;

    public RiskAssessmentDto toDto(RiskAssessment ra) {
        if (ra == null) {
            return null;
        }
        return new RiskAssessmentDto(ra.getRiskScore(), ra.getRiskLevel(), ra.getDecision(), rules(ra), ra.getCreatedAt());
    }

    public List<TriggeredRuleDto> rules(RiskAssessment ra) {
        return ra.getTriggeredRules().stream().map(this::rule).toList();
    }

    public TriggeredRuleDto rule(TriggeredRule r) {
        return new TriggeredRuleDto(r.getCode(), riskEngine.ruleName(r.getCode()), r.getScore(), r.getReason());
    }

    public RiskAssessmentSummaryDto toSummary(RiskAssessment ra) {
        Transaction tx = ra.getTransaction();
        return new RiskAssessmentSummaryDto(
                tx.getReferenceId(),
                tx.getAmount(),
                MaskingUtils.maskAccountNumber(tx.getToAccount().getAccountNumber()),
                MaskingUtils.maskName(tx.getToAccount().getOwner().getFullName()),
                ra.getRiskScore(),
                ra.getRiskLevel(),
                ra.getDecision(),
                rules(ra),
                ra.getCreatedAt());
    }

    /**
     * @param adminView admins see the customer's name and email; customers see only masked receiver details
     */
    public HeldTransferDto toHeldDto(HeldTransfer hold, boolean adminView) {
        Transaction tx = hold.getTransaction();
        RiskAssessment ra = hold.getRiskAssessment();
        return new HeldTransferDto(
                hold.getId(),
                tx.getReferenceId(),
                tx.getAmount(),
                MaskingUtils.maskAccountNumber(tx.getFromAccount().getAccountNumber()),
                MaskingUtils.maskAccountNumber(tx.getToAccount().getAccountNumber()),
                MaskingUtils.maskName(tx.getToAccount().getOwner().getFullName()),
                adminView ? tx.getInitiatedBy().getFullName() : null,
                adminView ? tx.getInitiatedBy().getEmail() : null,
                tx.getDescription(),
                hold.getHeldAt(),
                hold.getHoldUntil(),
                hold.getStatus(),
                ra.getRiskScore(),
                ra.getRiskLevel(),
                rules(ra),
                hold.getResolvedAt(),
                hold.getResolvedBy(),
                hold.getResolutionNote());
    }
}
