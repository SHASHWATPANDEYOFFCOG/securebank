package com.securebank.fraud;

import com.securebank.config.SecureBankProperties;
import com.securebank.entity.Account;
import com.securebank.entity.User;
import com.securebank.entity.enums.RiskLevel;
import com.securebank.support.Fixtures;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RiskEngineTest {

    private final SecureBankProperties properties = new SecureBankProperties();

    /** A rule with a fixed outcome, so the engine can be tested on its own. */
    private record StubRule(String code, int weight, boolean fires) implements FraudRule {
        @Override public String name() { return code; }
        @Override public String description() { return code; }
        @Override public RuleResult evaluate(RiskContext context) {
            return fires ? RuleResult.triggered(code, weight, "reason " + code) : RuleResult.notTriggered(code);
        }
    }

    private RiskContext context() {
        User sender = Fixtures.user(1, "a@test.dev");
        Account from = Fixtures.account(1, "502100000001", sender, "1000");
        Account to = Fixtures.account(2, "502100000002", Fixtures.user(2, "b@test.dev"), "1000");
        return new RiskContext(sender, from, to, null, BigDecimal.TEN, Fixtures.NOW);
    }

    @Test
    void sumsOnlyTriggeredRules() {
        RiskEngine engine = new RiskEngine(List.of(
                new StubRule("A", 25, true), new StubRule("B", 20, false), new StubRule("C", 15, true)), properties);
        RiskResult result = engine.assess(context());
        assertThat(result.score()).isEqualTo(40);
        assertThat(result.level()).isEqualTo(RiskLevel.MEDIUM);
        assertThat(result.triggeredRules()).extracting(RuleResult::code).containsExactlyInAnyOrder("A", "C");
    }

    @Test
    void capsScoreAt100() {
        RiskEngine engine = new RiskEngine(List.of(
                new StubRule("A", 40, true), new StubRule("B", 40, true), new StubRule("C", 40, true)), properties);
        RiskResult result = engine.assess(context());
        assertThat(result.score()).isEqualTo(100);
        assertThat(result.level()).isEqualTo(RiskLevel.HIGH);
        assertThat(result.triggeredRules()).hasSize(3);
    }

    @Test
    void noTriggeredRulesIsLowRiskWithZeroScore() {
        RiskEngine engine = new RiskEngine(List.of(new StubRule("A", 25, false)), properties);
        RiskResult result = engine.assess(context());
        assertThat(result.score()).isZero();
        assertThat(result.level()).isEqualTo(RiskLevel.LOW);
    }

    @ParameterizedTest(name = "score {0} -> {1}")
    @CsvSource({"0,LOW", "29,LOW", "30,MEDIUM", "69,MEDIUM", "70,HIGH", "100,HIGH"})
    void levelBoundaries(int score, RiskLevel expected) {
        RiskEngine engine = new RiskEngine(List.of(), properties);
        assertThat(engine.levelFor(score)).isEqualTo(expected);
    }

    @ParameterizedTest(name = "rule weight {0} alone -> {1}")
    @CsvSource({"29,LOW", "30,MEDIUM", "69,MEDIUM", "70,HIGH"})
    void boundariesThroughAssess(int weight, RiskLevel expected) {
        RiskEngine engine = new RiskEngine(List.of(new StubRule("X", weight, true)), properties);
        assertThat(engine.assess(context()).level()).isEqualTo(expected);
    }

    @Test
    void ruleNamesIncludeConfirmedMule() {
        RiskEngine engine = new RiskEngine(List.of(new StubRule("A", 1, true)), properties);
        assertThat(engine.ruleName(ScamShieldMessages.CONFIRMED_MULE)).isEqualTo("Confirmed scam account");
        assertThat(engine.ruleName("A")).isEqualTo("A");
        assertThat(engine.ruleName("UNKNOWN")).isEqualTo("UNKNOWN");
    }
}
