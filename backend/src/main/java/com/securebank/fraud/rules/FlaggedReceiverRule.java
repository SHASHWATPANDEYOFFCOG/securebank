package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.fraud.FraudRule;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import com.securebank.repository.AccountFlagRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;

/** The receiver has an open community-report or suspected-mule flag. Confirmed mules are blocked before scoring. */
@Component
@RequiredArgsConstructor
public class FlaggedReceiverRule implements FraudRule {

    public static final String CODE = "FLAGGED_RECEIVER";

    private final SecureBankProperties properties;
    private final AccountFlagRepository accountFlagRepository;

    @Override
    public String code() {
        return CODE;
    }

    @Override
    public String name() {
        return "Reported receiver";
    }

    @Override
    public String description() {
        return "The receiving account has been reported by other customers or shows mule-account behaviour.";
    }

    @Override
    public int weight() {
        return properties.getScamShield().getWeights().getFlaggedReceiver();
    }

    @Override
    public RuleResult evaluate(RiskContext context) {
        List<AccountFlag> open = accountFlagRepository
                .findByAccountNumberAndStatus(context.toAccount().getAccountNumber(), FlagStatus.OPEN);
        if (open.isEmpty()) {
            return RuleResult.notTriggered(CODE);
        }
        boolean community = open.stream().anyMatch(f -> f.getFlagType() == FlagType.COMMUNITY_REPORTED);
        String reason = community
                ? "Other users have reported this account for scams."
                : "This account has been receiving and quickly moving money from many people, a pattern used by scam (mule) accounts.";
        return RuleResult.triggered(CODE, weight(), reason);
    }
}
