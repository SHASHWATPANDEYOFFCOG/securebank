package com.securebank.service.impl;

import com.securebank.config.SecureBankProperties;
import com.securebank.dto.scamshield.FraudRuleInfoDto;
import com.securebank.dto.scamshield.RiskPolicyDto;
import com.securebank.dto.scamshield.ScamShieldSummaryDto;
import com.securebank.entity.User;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;
import com.securebank.fraud.RiskEngine;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.RiskAssessmentRepository;
import com.securebank.service.ScamShieldService;
import com.securebank.service.support.RiskViewMapper;
import com.securebank.service.support.UserResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ScamShieldServiceImpl implements ScamShieldService {

    static final List<RiskDecision> PREVENTED = List.of(RiskDecision.CANCELLED_BY_USER, RiskDecision.BLOCKED);

    private final UserResolver userResolver;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final HeldTransferRepository heldTransferRepository;
    private final RiskViewMapper riskViewMapper;
    private final RiskEngine riskEngine;
    private final SecureBankProperties properties;

    @Override
    @Transactional(readOnly = true)
    public ScamShieldSummaryDto getSummary(String email) {
        User user = userResolver.require(email);
        Map<RiskLevel, Long> byLevel = new EnumMap<>(RiskLevel.class);
        for (Object[] row : riskAssessmentRepository.countByLevelForUser(user.getId())) {
            byLevel.put((RiskLevel) row[0], (Long) row[1]);
        }
        long low = byLevel.getOrDefault(RiskLevel.LOW, 0L);
        long medium = byLevel.getOrDefault(RiskLevel.MEDIUM, 0L);
        long high = byLevel.getOrDefault(RiskLevel.HIGH, 0L);

        return new ScamShieldSummaryDto(
                true,
                low + medium + high,
                low,
                medium,
                high,
                heldTransferRepository.findByUserAndStatus(user.getId(), HoldStatus.HELD).size(),
                riskAssessmentRepository.countForUserByDecisionIn(user.getId(), PREVENTED),
                riskAssessmentRepository.sumAmountForUserByDecisionIn(user.getId(), PREVENTED),
                riskAssessmentRepository.countFlaggedReceiversForUser(user.getId()),
                riskAssessmentRepository.findRecentForUser(user.getId(), PageRequest.of(0, 8)).stream()
                        .map(riskViewMapper::toSummary)
                        .toList());
    }

    @Override
    public RiskPolicyDto getPolicy() {
        SecureBankProperties.ScamShield cfg = properties.getScamShield();
        List<FraudRuleInfoDto> rules = riskEngine.rules().stream()
                .map(r -> new FraudRuleInfoDto(r.code(), r.name(), r.description(), r.weight()))
                .toList();
        return new RiskPolicyDto(cfg.getMediumThreshold(), cfg.getHighThreshold(), cfg.getCoolingOffMinutes(), rules);
    }
}
