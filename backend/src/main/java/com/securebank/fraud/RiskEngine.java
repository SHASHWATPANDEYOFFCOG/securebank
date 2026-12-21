package com.securebank.fraud;

import com.securebank.config.SecureBankProperties;
import com.securebank.entity.enums.RiskLevel;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Runs every {@link FraudRule} against a transfer and combines the results.
 * The score is the sum of the triggered rules' weights, capped at 100.
 */
@Slf4j
@Service
public class RiskEngine {

    public static final int MAX_SCORE = 100;

    private final List<FraudRule> rules;
    private final Map<String, FraudRule> rulesByCode;
    private final int mediumThreshold;
    private final int highThreshold;

    public RiskEngine(List<FraudRule> rules, SecureBankProperties properties) {
        this.rules = rules.stream().sorted(Comparator.comparing(FraudRule::weight).reversed()).toList();
        this.rulesByCode = rules.stream().collect(Collectors.toMap(FraudRule::code, Function.identity()));
        this.mediumThreshold = properties.getScamShield().getMediumThreshold();
        this.highThreshold = properties.getScamShield().getHighThreshold();
    }

    public RiskResult assess(RiskContext context) {
        List<RuleResult> triggered = rules.stream()
                .map(rule -> rule.evaluate(context))
                .filter(RuleResult::triggered)
                .toList();

        int rawScore = triggered.stream().mapToInt(RuleResult::score).sum();
        int score = Math.min(rawScore, MAX_SCORE);
        RiskLevel level = levelFor(score);

        log.debug("Risk assessment for {} -> {}: score={} level={} rules={}",
                context.fromAccount().getAccountNumber(), context.toAccount().getAccountNumber(),
                score, level, triggered.stream().map(RuleResult::code).toList());
        return new RiskResult(score, level, triggered);
    }

    public RiskLevel levelFor(int score) {
        return RiskLevel.fromScore(score, mediumThreshold, highThreshold);
    }

    public List<FraudRule> rules() {
        return rules;
    }

    public Optional<FraudRule> rule(String code) {
        return Optional.ofNullable(rulesByCode.get(code));
    }

    /** Human name for a rule code, falling back to the code itself (e.g. for CONFIRMED_MULE). */
    public String ruleName(String code) {
        if (ScamShieldMessages.CONFIRMED_MULE.equals(code)) {
            return "Confirmed scam account";
        }
        return rule(code).map(FraudRule::name).orElse(code);
    }
}
