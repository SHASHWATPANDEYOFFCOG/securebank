package com.securebank.fraud;

/**
 * One fraud signal (Strategy pattern). Every implementation is a Spring {@code @Component};
 * {@link RiskEngine} receives all of them by injection, so adding a rule never changes the engine.
 */
public interface FraudRule {

    /** Stable machine code, e.g. {@code NEW_PAYEE}. */
    String code();

    /** Short human name shown in the UI. */
    String name();

    /** What the rule looks for, in plain language. */
    String description();

    /** Points added to the risk score when the rule triggers (from application.yml). */
    int weight();

    RuleResult evaluate(RiskContext context);
}
