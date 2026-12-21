package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.fraud.FraudRule;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import com.securebank.repository.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** More than N transfers within a short window: typical of a victim being coached through several payments. */
@Component
@RequiredArgsConstructor
public class VelocityRule implements FraudRule {

    public static final String CODE = "VELOCITY";

    private final SecureBankProperties properties;
    private final TransactionRepository transactionRepository;

    @Override
    public String code() {
        return CODE;
    }

    @Override
    public String name() {
        return "Rapid transfers";
    }

    @Override
    public String description() {
        SecureBankProperties.Rules rules = properties.getScamShield().getRules();
        return "More than " + rules.getVelocityMaxTransfers() + " transfers in " + rules.getVelocityWindowMinutes()
                + " minutes.";
    }

    @Override
    public int weight() {
        return properties.getScamShield().getWeights().getVelocity();
    }

    @Override
    public RuleResult evaluate(RiskContext context) {
        SecureBankProperties.Rules rules = properties.getScamShield().getRules();
        long recent = transactionRepository.countTransferAttemptsSince(context.user().getId(),
                context.now().minus(Duration.ofMinutes(rules.getVelocityWindowMinutes())));
        // "recent" excludes the transfer being assessed, so this one would be number recent + 1.
        if (recent + 1 > rules.getVelocityMaxTransfers()) {
            return RuleResult.triggered(CODE, weight(),
                    "You've made several transfers in a few minutes (" + (recent + 1) + " in the last "
                            + rules.getVelocityWindowMinutes() + " minutes).");
        }
        return RuleResult.notTriggered(CODE);
    }
}
