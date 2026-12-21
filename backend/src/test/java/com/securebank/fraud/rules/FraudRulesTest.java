package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.entity.Account;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.Payee;
import com.securebank.entity.User;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.support.Fixtures;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import static com.securebank.support.Fixtures.NOW;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** One triggering and one non-triggering case for every Scam Shield rule. */
class FraudRulesTest {

    private SecureBankProperties properties;
    private User sender;
    private Account from;
    private Account to;

    @BeforeEach
    void setUp() {
        properties = new SecureBankProperties();
        sender = Fixtures.user(1, "sender@test.dev");
        User receiver = Fixtures.user(2, "receiver@test.dev");
        from = Fixtures.account(10, "502100000010", sender, "100000");
        to = Fixtures.account(20, "502100000020", receiver, "5000");
    }

    private RiskContext context(Payee payee, String amount, Instant now) {
        return new RiskContext(sender, from, to, payee, new BigDecimal(amount), now);
    }

    private RiskContext context(Payee payee, String amount) {
        return context(payee, amount, NOW);
    }

    @Nested
    @DisplayName("NEW_PAYEE")
    class NewPayee {
        private final NewPayeeRule rule = new NewPayeeRule(properties());

        @Test
        void triggersOnFirstPaymentToPayee() {
            RuleResult result = rule.evaluate(context(Fixtures.newPayee(sender, to), "1000"));
            assertThat(result.triggered()).isTrue();
            assertThat(result.score()).isEqualTo(25);
            assertThat(result.reason()).isEqualTo("This is your first payment to this person.");
        }

        @Test
        void triggersWhenPayeeAddedLessThanADayAgoEvenIfPaid() {
            Payee payee = Fixtures.newPayee(sender, to);
            payee.setFirstTransferAt(NOW.minus(Duration.ofHours(1)));
            assertThat(rule.evaluate(context(payee, "1000")).triggered()).isTrue();
        }

        @Test
        void doesNotTriggerForEstablishedPayee() {
            assertThat(rule.evaluate(context(Fixtures.establishedPayee(sender, to), "1000")).triggered()).isFalse();
        }

        @Test
        void doesNotTriggerForOwnAccountTransfer() {
            to.setOwner(sender);
            assertThat(rule.evaluate(context(null, "1000")).triggered()).isFalse();
        }
    }

    @Nested
    @DisplayName("AMOUNT_SPIKE")
    class AmountSpike {
        private final TransactionRepository repo = mock(TransactionRepository.class);
        private final AmountSpikeRule rule = new AmountSpikeRule(properties(), repo);

        @BeforeEach
        void history() {
            when(repo.countCompletedOutgoingSince(eq(1L), any())).thenReturn(20L);
            when(repo.averageOutgoingSince(eq(1L), any())).thenReturn(1500.0);
        }

        @Test
        void triggersAboveThreeTimesAverageAndExplainsTheMultiple() {
            RuleResult result = rule.evaluate(context(null, "9000"));
            assertThat(result.triggered()).isTrue();
            assertThat(result.reason()).isEqualTo("This is 6x more than you usually send.");
        }

        @Test
        void doesNotTriggerAtOrBelowThreeTimesAverage() {
            assertThat(rule.evaluate(context(null, "4500")).triggered()).isFalse();
        }

        @Test
        void doesNotTriggerWithoutEnoughHistory() {
            when(repo.countCompletedOutgoingSince(anyLong(), any())).thenReturn(1L);
            assertThat(rule.evaluate(context(null, "90000")).triggered()).isFalse();
        }
    }

    @Nested
    @DisplayName("VELOCITY")
    class Velocity {
        private final TransactionRepository repo = mock(TransactionRepository.class);
        private final VelocityRule rule = new VelocityRule(properties(), repo);

        @Test
        void triggersOnFourthTransferInTenMinutes() {
            when(repo.countTransferAttemptsSince(eq(1L), eq(NOW.minus(Duration.ofMinutes(10))))).thenReturn(3L);
            RuleResult result = rule.evaluate(context(null, "100"));
            assertThat(result.triggered()).isTrue();
            assertThat(result.score()).isEqualTo(20);
        }

        @Test
        void doesNotTriggerOnThirdTransfer() {
            when(repo.countTransferAttemptsSince(anyLong(), any())).thenReturn(2L);
            assertThat(rule.evaluate(context(null, "100")).triggered()).isFalse();
        }
    }

    @Nested
    @DisplayName("ODD_HOURS")
    class OddHours {
        private final OddHoursRule rule = new OddHoursRule(properties());

        @Test
        void triggersAtTwoAmIndiaTime() {
            Instant twoAmIst = Instant.parse("2026-06-14T20:30:00Z");
            assertThat(rule.evaluate(context(null, "100", twoAmIst)).triggered()).isTrue();
        }

        @Test
        void doesNotTriggerAtNoon() {
            assertThat(rule.evaluate(context(null, "100", NOW)).triggered()).isFalse();
        }

        @Test
        void doesNotTriggerAtFiveAmBoundary() {
            Instant fiveAmIst = Instant.parse("2026-06-14T23:30:00Z");
            assertThat(rule.evaluate(context(null, "100", fiveAmIst)).triggered()).isFalse();
        }
    }

    @Nested
    @DisplayName("BALANCE_DRAIN")
    class BalanceDrain {
        private final BalanceDrainRule rule = new BalanceDrainRule(properties());

        @Test
        void triggersAboveEightyPercentOfBalance() {
            assertThat(rule.evaluate(context(null, "80000.01")).triggered()).isTrue();
        }

        @Test
        void doesNotTriggerAtEightyPercent() {
            assertThat(rule.evaluate(context(null, "80000")).triggered()).isFalse();
        }
    }

    @Nested
    @DisplayName("RECENT_SECURITY_CHANGE")
    class RecentSecurityChange {
        private final RecentSecurityChangeRule rule = new RecentSecurityChangeRule(properties());

        @Test
        void triggersWhenPasswordChangedInLast24Hours() {
            sender.setPasswordChangedAt(NOW.minus(Duration.ofHours(3)));
            assertThat(rule.evaluate(context(null, "100")).triggered()).isTrue();
        }

        @Test
        void doesNotTriggerForOldOrNoPasswordChange() {
            assertThat(rule.evaluate(context(null, "100")).triggered()).isFalse();
            sender.setPasswordChangedAt(NOW.minus(Duration.ofDays(3)));
            assertThat(rule.evaluate(context(null, "100")).triggered()).isFalse();
        }
    }

    @Nested
    @DisplayName("FLAGGED_RECEIVER")
    class FlaggedReceiver {
        private final AccountFlagRepository repo = mock(AccountFlagRepository.class);
        private final FlaggedReceiverRule rule = new FlaggedReceiverRule(properties(), repo);

        @Test
        void triggersForOpenCommunityFlag() {
            when(repo.findByAccountNumberAndStatus(to.getAccountNumber(), FlagStatus.OPEN)).thenReturn(List.of(
                    AccountFlag.builder().flagType(FlagType.COMMUNITY_REPORTED).status(FlagStatus.OPEN).build()));
            RuleResult result = rule.evaluate(context(null, "100"));
            assertThat(result.triggered()).isTrue();
            assertThat(result.score()).isEqualTo(40);
            assertThat(result.reason()).isEqualTo("Other users have reported this account for scams.");
        }

        @Test
        void explainsMulePatternForSuspectedMuleFlag() {
            when(repo.findByAccountNumberAndStatus(to.getAccountNumber(), FlagStatus.OPEN)).thenReturn(List.of(
                    AccountFlag.builder().flagType(FlagType.SUSPECTED_MULE).status(FlagStatus.OPEN).build()));
            assertThat(rule.evaluate(context(null, "100")).reason()).contains("mule");
        }

        @Test
        void doesNotTriggerWithoutOpenFlags() {
            when(repo.findByAccountNumberAndStatus(any(), any())).thenReturn(List.of());
            assertThat(rule.evaluate(context(null, "100")).triggered()).isFalse();
        }
    }

    private SecureBankProperties properties() {
        return properties == null ? new SecureBankProperties() : properties;
    }
}
