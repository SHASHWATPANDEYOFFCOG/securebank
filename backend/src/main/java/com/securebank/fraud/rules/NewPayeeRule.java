package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.entity.Payee;
import com.securebank.fraud.FraudRule;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** First payment to a payee, or a payee added in the last 24 hours. */
@Component
@RequiredArgsConstructor
public class NewPayeeRule implements FraudRule {

    public static final String CODE = "NEW_PAYEE";

    private final SecureBankProperties properties;

    @Override
    public String code() {
        return CODE;
    }

    @Override
    public String name() {
        return "New payee";
    }

    @Override
    public String description() {
        return "First payment to this person, or the payee was added in the last "
                + properties.getScamShield().getRules().getNewPayeeHours() + " hours.";
    }

    @Override
    public int weight() {
        return properties.getScamShield().getWeights().getNewPayee();
    }

    @Override
    public RuleResult evaluate(RiskContext context) {
        Payee payee = context.payee();
        if (payee == null || context.ownAccountTransfer()) {
            return RuleResult.notTriggered(CODE);
        }
        if (payee.getFirstTransferAt() == null) {
            return RuleResult.triggered(CODE, weight(), "This is your first payment to this person.");
        }
        Duration age = Duration.between(payee.getAddedAt(), context.now());
        if (age.toHours() < properties.getScamShield().getRules().getNewPayeeHours()) {
            return RuleResult.triggered(CODE, weight(), "You added this payee less than a day ago.");
        }
        return RuleResult.notTriggered(CODE);
    }
}
