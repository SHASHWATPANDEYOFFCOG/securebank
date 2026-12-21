package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.fraud.FraudRule;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import com.securebank.repository.TransactionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;

/** Amount is more than N times the customer's average completed transfer over the lookback window. */
@Component
@RequiredArgsConstructor
public class AmountSpikeRule implements FraudRule {

    public static final String CODE = "AMOUNT_SPIKE";

    private final SecureBankProperties properties;
    private final TransactionRepository transactionRepository;

    @Override
    public String code() {
        return CODE;
    }

    @Override
    public String name() {
        return "Unusual amount";
    }

    @Override
    public String description() {
        SecureBankProperties.Rules rules = properties.getScamShield().getRules();
        return "Amount is more than " + rules.getAmountSpikeMultiplier() + "x your average transfer over the last "
                + rules.getAmountSpikeLookbackDays() + " days.";
    }

    @Override
    public int weight() {
        return properties.getScamShield().getWeights().getAmountSpike();
    }

    @Override
    public RuleResult evaluate(RiskContext context) {
        SecureBankProperties.Rules rules = properties.getScamShield().getRules();
        Long userId = context.user().getId();
        Instant since = context.now().minus(Duration.ofDays(rules.getAmountSpikeLookbackDays()));

        long history = transactionRepository.countCompletedOutgoingSince(userId, since);
        if (history < rules.getAmountSpikeMinHistory()) {
            return RuleResult.notTriggered(CODE);
        }
        Double average = transactionRepository.averageOutgoingSince(userId, since);
        if (average == null || average <= 0) {
            return RuleResult.notTriggered(CODE);
        }

        BigDecimal baseline = BigDecimal.valueOf(average);
        BigDecimal threshold = baseline.multiply(BigDecimal.valueOf(rules.getAmountSpikeMultiplier()));
        if (context.amount().compareTo(threshold) <= 0) {
            return RuleResult.notTriggered(CODE);
        }

        BigDecimal ratio = context.amount().divide(baseline, 0, RoundingMode.HALF_UP);
        return RuleResult.triggered(CODE, weight(),
                "This is " + ratio.toPlainString() + "x more than you usually send.");
    }
}
