package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.fraud.FraudRule;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;

/** Password changed recently: account takeovers usually start with a credential change. */
@Component
@RequiredArgsConstructor
public class RecentSecurityChangeRule implements FraudRule {

    public static final String CODE = "RECENT_SECURITY_CHANGE";

    private final SecureBankProperties properties;

    @Override
    public String code() {
        return CODE;
    }

    @Override
    public String name() {
        return "Recent security change";
    }

    @Override
    public String description() {
        return "Your password was changed in the last "
                + properties.getScamShield().getRules().getSecurityChangeHours() + " hours.";
    }

    @Override
    public int weight() {
        return properties.getScamShield().getWeights().getRecentSecurityChange();
    }

    @Override
    public RuleResult evaluate(RiskContext context) {
        Instant changedAt = context.user().getPasswordChangedAt();
        if (changedAt == null) {
            return RuleResult.notTriggered(CODE);
        }
        Duration since = Duration.between(changedAt, context.now());
        if (since.toHours() < properties.getScamShield().getRules().getSecurityChangeHours()) {
            return RuleResult.triggered(CODE, weight(), "Your password was changed recently.");
        }
        return RuleResult.notTriggered(CODE);
    }
}
