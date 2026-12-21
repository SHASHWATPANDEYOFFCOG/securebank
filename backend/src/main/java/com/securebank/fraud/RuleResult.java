package com.securebank.fraud;

/** Outcome of one {@link FraudRule}: whether it fired, how many points it adds and the reason shown to the customer. */
public record RuleResult(String code, boolean triggered, int score, String reason) {

    public static RuleResult triggered(String code, int score, String reason) {
        return new RuleResult(code, true, score, reason);
    }

    public static RuleResult notTriggered(String code) {
        return new RuleResult(code, false, 0, null);
    }
}
