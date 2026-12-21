package com.securebank.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.securebank.entity.Account;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.Payee;
import com.securebank.entity.Transaction;
import com.securebank.entity.User;
import com.securebank.entity.enums.*;
import com.securebank.fraud.HoldReleaseScheduler;
import com.securebank.fraud.MuleDetectionService;
import com.securebank.repository.*;
import com.securebank.security.JwtService;
import com.securebank.support.MutableClock;
import com.securebank.support.TestClockConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full transfer flows through HTTP, Spring Security, the services and H2.
 * The clock is controllable, so cooling-off windows can be fast-forwarded.
 */
class ScamShieldIntegrationTest extends IntegrationTestBase {

    @Autowired HoldReleaseScheduler holdReleaseScheduler;
    @Autowired MuleDetectionService muleDetectionService;

    // ------------------------------------------------------------------ security

    @Test
    void apiRequiresAuthenticationAndAdminRole() throws Exception {
        mvc.perform(get("/api/accounts")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
        User customer = user("Plain Customer");
        mvc.perform(get("/api/admin/fraud/stats").header("Authorization", token(customer)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/accounts").header("Authorization", "Bearer not-a-jwt"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void registerThenLoginThroughTheRealSecurityChain() throws Exception {
        String email = "new-" + UUID.randomUUID() + "@test.dev";
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"New Customer\",\"email\":\"" + email + "\",\"password\":\"Str0ng!Pass\"}"))
                .andExpect(status().isCreated());
        MvcResult login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Str0ng!Pass\"}"))
                .andExpect(status().isOk()).andReturn();
        String token = body(login).get("token").asText();
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email));
    }

    // ------------------------------------------------------------------ decisions

    @Test
    void lowRiskTransferCompletesInstantly() throws Exception {
        User priya = user("Priya Low");
        Account from = account(priya, "50000");
        Account to = account(user("Rahul Low"), "1000");
        payee(priya, to, true);

        JsonNode response = body(transfer(priya, from, to, "500", 200));

        assertThat(response.get("outcome").asText()).isEqualTo("COMPLETED");
        assertThat(response.get("risk").get("level").asText()).isEqualTo("LOW");
        assertThat(reload(from).getBalance()).isEqualByComparingTo("49500");
        assertThat(reload(to).getBalance()).isEqualByComparingTo("1500");
    }

    @Test
    void mediumRiskReturns202AndOnlyCompletesAfterConfirmation() throws Exception {
        User priya = user("Priya Medium");
        Account from = account(priya, "50000");
        Account to = account(user("Kavya Medium"), "1000");
        payee(priya, to, false); // NEW_PAYEE 25 + BALANCE_DRAIN 20 = 45 -> MEDIUM

        JsonNode response = body(transfer(priya, from, to, "45000", 202));
        assertThat(response.get("outcome").asText()).isEqualTo("CONFIRMATION_REQUIRED");
        assertThat(response.get("risk").get("score").asInt()).isEqualTo(45);
        assertThat(reload(from).getBalance()).isEqualByComparingTo("50000");

        String ref = response.get("referenceId").asText();
        mvc.perform(post("/api/transfers/" + ref + "/confirm").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"acknowledged\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("COMPLETED"))
                .andExpect(jsonPath("$.risk.decision").value("CONFIRMED_BY_USER"));
        assertThat(reload(from).getBalance()).isEqualByComparingTo("5000");
        assertThat(reload(to).getBalance()).isEqualByComparingTo("46000");
    }

    @Test
    void highRiskIsHeldWithBalanceReservedAndCanBeCancelled() throws Exception {
        User priya = user("Priya High");
        Account from = account(priya, "100000");
        Account to = account(user("Scammer High"), "0");
        payee(priya, to, false);
        flag(to, FlagType.COMMUNITY_REPORTED, FlagStatus.OPEN); // 25 + 40 + 20 (drain) = 85

        JsonNode response = body(transfer(priya, from, to, "95000", 202));
        assertThat(response.get("outcome").asText()).isEqualTo("HELD");
        assertThat(response.get("risk").get("level").asText()).isEqualTo("HIGH");
        assertThat(response.get("holdUntil").asText()).isNotBlank();

        Account held = reload(from);
        assertThat(held.getBalance()).isEqualByComparingTo("5000");
        assertThat(held.getReservedBalance()).isEqualByComparingTo("95000");
        assertThat(reload(to).getBalance()).isEqualByComparingTo("0");

        String ref = response.get("referenceId").asText();
        mvc.perform(post("/api/transfers/" + ref + "/cancel").header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("CANCELLED"))
                .andExpect(jsonPath("$.risk.decision").value("CANCELLED_BY_USER"));

        Account refunded = reload(from);
        assertThat(refunded.getBalance()).isEqualByComparingTo("100000");
        assertThat(refunded.getReservedBalance()).isEqualByComparingTo("0");
        assertThat(reload(to).getBalance()).isEqualByComparingTo("0");
    }

    @Test
    void schedulerReleasesAnExpiredHold() throws Exception {
        User priya = user("Priya Release");
        Account from = account(priya, "100000");
        Account to = account(user("Receiver Release"), "0");
        payee(priya, to, false);
        flag(to, FlagType.SUSPECTED_MULE, FlagStatus.OPEN);
        String ref = body(transfer(priya, from, to, "90000", 202)).get("referenceId").asText();

        clock.advance(Duration.ofMinutes(10));
        assertThat(holdReleaseScheduler.releaseExpiredHolds()).isZero();
        assertThat(reload(to).getBalance()).isEqualByComparingTo("0");

        clock.advance(Duration.ofMinutes(21));
        assertThat(holdReleaseScheduler.releaseExpiredHolds()).isEqualTo(1);

        assertThat(reload(to).getBalance()).isEqualByComparingTo("90000");
        assertThat(reload(from).getReservedBalance()).isEqualByComparingTo("0");
        Transaction tx = transactions.findByReferenceId(ref).orElseThrow();
        assertThat(tx.getStatus()).isEqualTo(TransactionStatus.SUCCESS);
        assertThat(holds.findByTransactionId(tx.getId()).orElseThrow().getStatus()).isEqualTo(HoldStatus.RELEASED);
    }

    @Test
    void transferToConfirmedMuleIsBlockedOutright() throws Exception {
        User sender = user("Sender Mule");
        Account from = account(sender, "20000");
        Account mule = account(user("Confirmed Mule"), "0");
        payee(sender, mule, true);
        flag(mule, FlagType.SUSPECTED_MULE, FlagStatus.CONFIRMED);

        JsonNode response = body(transfer(sender, from, mule, "100", 403));
        assertThat(response.get("outcome").asText()).isEqualTo("BLOCKED");
        assertThat(response.get("risk").get("rules").get(0).get("code").asText()).isEqualTo("CONFIRMED_MULE");
        assertThat(reload(from).getBalance()).isEqualByComparingTo("20000");
    }

    @Test
    void failedTransferIsStillRecorded() throws Exception {
        User sender = user("Sender Broke");
        Account from = account(sender, "100");
        Account to = account(user("Receiver Broke"), "0");
        payee(sender, to, true);

        mvc.perform(post("/api/transfers").header("Authorization", token(sender)).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("fromAccountNumber", from.getAccountNumber(),
                                "toAccountNumber", to.getAccountNumber(), "amount", 5000))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_BALANCE"));

        mvc.perform(get("/api/accounts/" + from.getId() + "/transactions?status=FAILED").header("Authorization", token(sender)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].failureReason").exists());
    }

    // ------------------------------------------------------------------ community reports & mule detection

    private MvcResult report(User reporter, String accountNumber) throws Exception {
        return mvc.perform(post("/api/scam-reports").header("Authorization", token(reporter))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("accountNumber", accountNumber, "category", "FAKE_JOB",
                                "description", "Asked for a registration fee for a work-from-home job."))))
                .andExpect(status().isCreated())
                .andReturn();
    }

    @Test
    void threeReportsFromDifferentUsersCreateAFlag() throws Exception {
        Account target = account(user("Reported Person"), "0");
        assertThat(body(report(user("Reporter A"), target.getAccountNumber())).get("accountFlagged").asBoolean()).isFalse();
        assertThat(body(report(user("Reporter B"), target.getAccountNumber())).get("accountFlagged").asBoolean()).isFalse();
        assertThat(body(report(user("Reporter C"), target.getAccountNumber())).get("accountFlagged").asBoolean()).isTrue();

        assertThat(flags.findFirstByAccountNumberAndFlagTypeAndStatusIn(target.getAccountNumber(),
                FlagType.COMMUNITY_REPORTED, List.of(FlagStatus.OPEN))).isPresent();
    }

    @Test
    void threeReportsFromTheSameUserDoNotCreateAFlag() throws Exception {
        Account target = account(user("Reported Once"), "0");
        User reporter = user("Persistent Reporter");
        for (int i = 0; i < 3; i++) {
            assertThat(body(report(reporter, target.getAccountNumber())).get("accountFlagged").asBoolean()).isFalse();
        }
        assertThat(flags.findByAccountNumberAndStatus(target.getAccountNumber(), FlagStatus.OPEN)).isEmpty();
    }

    @Test
    void muleDetectionFlagsFanInFastOut() {
        User muleOwner = user("Mule Owner");
        Account mule = account(muleOwner, "0");
        Account cashOut = account(user("Cash Out"), "0");
        Account quiet = account(user("Quiet Receiver"), "0");
        Instant now = clock.instant();
        for (int i = 0; i < 5; i++) {
            Account sender = account(user("Victim " + i), "50000");
            save(sender, mule, "10000", now.minus(Duration.ofHours(6 - i)));
            save(sender, quiet, "1000", now.minus(Duration.ofHours(6 - i))); // fan-in but money stays
        }
        save(mule, cashOut, "45000", now.minus(Duration.ofMinutes(30)));

        muleDetectionService.detect();

        assertThat(flags.findFirstByAccountNumberAndFlagTypeAndStatusIn(mule.getAccountNumber(), FlagType.SUSPECTED_MULE,
                List.of(FlagStatus.OPEN))).isPresent();
        assertThat(flags.findFirstByAccountNumberAndFlagTypeAndStatusIn(quiet.getAccountNumber(), FlagType.SUSPECTED_MULE,
                List.of(FlagStatus.OPEN))).isEmpty();
    }

    private void save(Account from, Account to, String amount, Instant when) {
        transactions.save(Transaction.builder().referenceId(UUID.randomUUID().toString()).fromAccount(from).toAccount(to)
                .amount(new BigDecimal(amount)).type(TransactionType.TRANSFER).status(TransactionStatus.SUCCESS)
                .timestamp(when).completedAt(when).build());
    }

    // ------------------------------------------------------------------ panic freeze

    @Test
    void panicFreezeFreezesAllAccountsAndCancelsHolds() throws Exception {
        User priya = user("Priya Panic");
        Account savings = account(priya, "100000");
        Account current = account(priya, "20000");
        Account scammer = account(user("Scammer Panic"), "0");
        payee(priya, scammer, false);
        flag(scammer, FlagType.COMMUNITY_REPORTED, FlagStatus.OPEN);
        transfer(priya, savings, scammer, "95000", 202);
        assertThat(reload(savings).getReservedBalance()).isEqualByComparingTo("95000");

        mvc.perform(post("/api/security/panic-freeze").header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.frozenAccounts").value(2))
                .andExpect(jsonPath("$.cancelledHolds").value(1))
                .andExpect(jsonPath("$.helpline").value("1930"));

        assertThat(reload(savings).getStatus()).isEqualTo(AccountStatus.FROZEN);
        assertThat(reload(current).getStatus()).isEqualTo(AccountStatus.FROZEN);
        assertThat(reload(savings).getBalance()).isEqualByComparingTo("100000");
        assertThat(reload(savings).getReservedBalance()).isEqualByComparingTo("0");

        mvc.perform(post("/api/security/unfreeze").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"Customer@123\",\"confirm\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unfrozenAccounts").value(2));
        assertThat(reload(savings).getStatus()).isEqualTo(AccountStatus.ACTIVE);
    }
}
