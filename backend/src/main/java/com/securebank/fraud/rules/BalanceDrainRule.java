package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.fraud.FraudRule;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/** The transfer would empty most of the sending account. */
@Component
@RequiredArgsConstructor
public class BalanceDrainRule implements FraudRule {

    public static final String CODE = "BALANCE_DRAIN";

    private final SecureBankProperties properties;

    @Override
    public String code() {
        return CODE;
    }

    @Override
    public String name() {
        return "Empties account";
    }

    @Override
    public String description() {
        return "Transfer takes more than " + properties.getScamShield().getRules().getBalanceDrainPercent()
                + "% of the account balance.";
    }

    @Override
    public int weight() {
        return properties.getScamShield().getWeights().getBalanceDrain();
    }

    @Override
    public RuleResult evaluate(RiskContext context) {
        BigDecimal balance = context.fromAccount().getBalance();
        if (balance.signum() <= 0) {
            return RuleResult.notTriggered(CODE);
        }
        BigDecimal limit = balance
                .multiply(BigDecimal.valueOf(properties.getScamShield().getRules().getBalanceDrainPercent()))
                .divide(BigDecimal.valueOf(100));
        if (context.amount().compareTo(limit) > 0) {
            return RuleResult.triggered(CODE, weight(), "This will empty most of your account.");
        }
        return RuleResult.notTriggered(CODE);
    }
}
