package com.securebank.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.securebank.entity.Account;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.entity.enums.Role;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.fraud.HoldReleaseScheduler;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Accounts, payees, history, statements, the security center and the admin/fraud back office over HTTP. */
class BankingOperationsIntegrationTest extends IntegrationTestBase {

    @Autowired HoldReleaseScheduler holdReleaseScheduler;

    // ------------------------------------------------------------------ accounts, history, statements

    @Test
    void customerOpensAccountAndSeesItInSummary() throws Exception {
        User customer = user("Opener");
        mvc.perform(post("/api/accounts").header("Authorization", token(customer)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountType\":\"CURRENT\",\"initialDeposit\":2500}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accountType").value("CURRENT"))
                .andExpect(jsonPath("$.balance").value(2500.0));
        mvc.perform(post("/api/accounts").header("Authorization", token(customer)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountType\":\"SAVINGS\",\"initialDeposit\":500000}"))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/accounts/summary").header("Authorization", token(customer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountCount").value(1))
                .andExpect(jsonPath("$.totalBalance").value(2500.0))
                .andExpect(jsonPath("$.monthlyFlow.length()").value(6))
                .andExpect(jsonPath("$.recentTransactions[0].type").value("DEPOSIT"));
    }

    @Test
    void historySupportsFiltersSortingAndOwnership() throws Exception {
        User priya = user("History Owner");
        Account from = account(priya, "50000");
        Account to = account(user("History Payee"), "0");
        payee(priya, to, true);
        transfer(priya, from, to, "100", 200);
        transfer(priya, from, to, "900", 200);
        transfer(priya, from, to, "400", 200);

        String base = "/api/accounts/" + from.getId() + "/transactions";
        mvc.perform(get(base + "?sort=amount,desc").header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[0].amount").value(900.0))
                .andExpect(jsonPath("$.content[0].direction").value("DEBIT"))
                .andExpect(jsonPath("$.content[0].riskLevel").value("LOW"));
        mvc.perform(get(base + "?minAmount=300&maxAmount=500").header("Authorization", token(priya)))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(base + "?type=DEPOSIT").header("Authorization", token(priya)))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get(base + "?from=2026-06-15&to=2026-06-15&search=test&sort=hackerField,asc&size=2")
                        .header("Authorization", token(priya)))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content.length()").value(2));

        mvc.perform(get("/api/transfers/limits").header("Authorization", token(priya)))
                .andExpect(jsonPath("$.dailyLimit").value(200000))
                .andExpect(jsonPath("$.usedToday").value(1400.0))
                .andExpect(jsonPath("$.remainingToday").value(198600.0));

        mvc.perform(get(base).header("Authorization", token(user("Snooper"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/accounts/" + from.getId()).header("Authorization", token(priya)))
                .andExpect(status().isOk());
    }

    @Test
    void statementDownloadsAsPdf() throws Exception {
        User priya = user("Statement Owner");
        Account from = account(priya, "50000");
        Account to = account(user("Statement Payee"), "0");
        payee(priya, to, true);
        transfer(priya, from, to, "1200", 200);

        MvcResult result = mvc.perform(get("/api/accounts/" + from.getId() + "/statement?from=2026-06-01&to=2026-06-30")
                        .header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("attachment")))
                .andReturn();
        byte[] pdf = result.getResponse().getContentAsByteArray();
        assertThat(new String(pdf, 0, 4)).isEqualTo("%PDF");

        mvc.perform(get("/api/accounts/" + from.getId() + "/statement?from=2026-06-30&to=2026-06-01")
                        .header("Authorization", token(priya)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/accounts/" + from.getId() + "/statement?from=2025-01-01&to=2026-06-30")
                        .header("Authorization", token(priya)))
                .andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------------ payees

    @Test
    void payeeLookupAddListAndRemove() throws Exception {
        User priya = user("Payee Owner");
        Account own = account(priya, "100");
        Account target = account(user("Rajesh Kumar"), "100");
        flag(target, FlagType.COMMUNITY_REPORTED, FlagStatus.OPEN);

        mvc.perform(get("/api/payees/lookup?accountNumber=" + target.getAccountNumber()).header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maskedName").value("R****h K****r"))
                .andExpect(jsonPath("$.flagged").value(true))
                .andExpect(jsonPath("$.warning").exists());
        mvc.perform(get("/api/payees/lookup?accountNumber=123").header("Authorization", token(priya)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/payees/lookup?accountNumber=999999999999").header("Authorization", token(priya)))
                .andExpect(status().isNotFound());

        String add = "{\"accountNumber\":\"" + target.getAccountNumber() + "\",\"nickname\":\"Rajesh\"}";
        MvcResult added = mvc.perform(post("/api/payees").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON).content(add))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.newPayee").value(true))
                .andExpect(jsonPath("$.flagged").value(true))
                .andReturn();
        mvc.perform(post("/api/payees").header("Authorization", token(priya)).contentType(MediaType.APPLICATION_JSON).content(add))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/payees").header("Authorization", token(priya)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"" + own.getAccountNumber() + "\",\"nickname\":\"Me\"}"))
                .andExpect(status().isConflict());

        mvc.perform(get("/api/payees").header("Authorization", token(priya)))
                .andExpect(jsonPath("$.length()").value(1));
        long id = body(added).get("id").asLong();
        mvc.perform(delete("/api/payees/" + id).header("Authorization", token(user("Other"))))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/payees/" + id).header("Authorization", token(priya)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/payees").header("Authorization", token(priya)))
                .andExpect(jsonPath("$.length()").value(0));
    }

    // ------------------------------------------------------------------ security center & scam shield summary

    @Test
    void securityCenterShowsStatusChangesPasswordAndListsEvents() throws Exception {
        User priya = user("Security Owner");
        account(priya, "1000");

        mvc.perform(get("/api/security/status").header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scamShieldEnabled").value(true))
                .andExpect(jsonPath("$.activeAccounts").value(1));

        mvc.perform(post("/api/security/change-password").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"wrong\",\"newPassword\":\"N3w!Password\"}"))
                .andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/api/security/change-password").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"Customer@123\",\"newPassword\":\"Customer@123\"}"))
                .andExpect(status().isUnprocessableEntity());
        mvc.perform(post("/api/security/change-password").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"Customer@123\",\"newPassword\":\"N3w!Password\"}"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/security/status").header("Authorization", token(priya)))
                .andExpect(jsonPath("$.passwordChangedAt").exists())
                .andExpect(jsonPath("$.warnings[0]").value(org.hamcrest.Matchers.containsString("password")));
        mvc.perform(get("/api/security/events").header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].action", hasItem("PASSWORD_CHANGED")));
        mvc.perform(post("/api/security/unfreeze").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"N3w!Password\",\"confirm\":true}"))
                .andExpect(status().isConflict());
    }

    @Test
    void recentPasswordChangeRaisesTransferRisk() throws Exception {
        User priya = user("Changed Password");
        priya.setPasswordChangedAt(clock.instant().minus(Duration.ofHours(1)));
        users.save(priya);
        Account from = account(priya, "50000");
        Account to = account(user("Changed Receiver"), "0");
        payee(priya, to, false);

        JsonNode response = body(transfer(priya, from, to, "1000", 202));
        assertThat(response.get("risk").get("score").asInt()).isEqualTo(45);
    }

    @Test
    void scamShieldSummaryAndPolicyReflectRealAssessments() throws Exception {
        User priya = user("Summary Owner");
        Account from = account(priya, "100000");
        Account safe = account(user("Summary Safe"), "0");
        Account risky = account(user("Summary Risky"), "0");
        payee(priya, safe, true);
        payee(priya, risky, false);
        flag(risky, FlagType.COMMUNITY_REPORTED, FlagStatus.OPEN);
        transfer(priya, from, safe, "100", 200);
        String ref = body(transfer(priya, from, risky, "90000", 202)).get("referenceId").asText();
        mvc.perform(post("/api/transfers/" + ref + "/cancel").header("Authorization", token(priya))).andExpect(status().isOk());

        mvc.perform(get("/api/scam-shield/summary").header("Authorization", token(priya)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAssessed").value(2))
                .andExpect(jsonPath("$.lowCount").value(1))
                .andExpect(jsonPath("$.highCount").value(1))
                .andExpect(jsonPath("$.scamsPrevented").value(1))
                .andExpect(jsonPath("$.amountProtected").value(90000.0))
                .andExpect(jsonPath("$.flaggedReceiversEncountered").value(1))
                .andExpect(jsonPath("$.recentAssessments[0].decision").value("CANCELLED_BY_USER"));
        mvc.perform(get("/api/scam-shield/policy").header("Authorization", token(priya)))
                .andExpect(jsonPath("$.rules.length()").value(7))
                .andExpect(jsonPath("$.mediumThreshold").value(30))
                .andExpect(jsonPath("$.highThreshold").value(70));
        mvc.perform(get("/api/transfers/" + ref).header("Authorization", token(priya)))
                .andExpect(jsonPath("$.outcome").value("CANCELLED"));
        mvc.perform(get("/api/transfers/" + ref).header("Authorization", token(user("Stranger"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void unconfirmedMediumRiskTransfersExpire() throws Exception {
        User priya = user("Expiry Owner");
        Account from = account(priya, "50000");
        Account to = account(user("Expiry Payee"), "0");
        payee(priya, to, false);
        String ref = body(transfer(priya, from, to, "45000", 202)).get("referenceId").asText();

        clock.advance(Duration.ofMinutes(16));
        holdReleaseScheduler.run();

        assertThat(transactions.findByReferenceId(ref).orElseThrow().getStatus()).isEqualTo(TransactionStatus.CANCELLED);
        mvc.perform(post("/api/transfers/" + ref + "/confirm").header("Authorization", token(priya))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"acknowledged\":true}"))
                .andExpect(status().isConflict());
    }

    // ------------------------------------------------------------------ admin & fraud monitoring

    @Test
    void adminManagesUsersAccountsTransactionsAndAuditLogs() throws Exception {
        User admin = user("Admin One", Role.ADMIN);
        User customer = user("Managed Customer");
        Account account = account(customer, "1000");

        mvc.perform(get("/api/admin/overview").header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers", greaterThanOrEqualTo(2)));
        mvc.perform(get("/api/admin/users?search=Managed").header("Authorization", token(admin)))
                .andExpect(jsonPath("$.content[0].accountCount").value(1));
        mvc.perform(get("/api/admin/accounts?search=" + account.getAccountNumber()).header("Authorization", token(admin)))
                .andExpect(jsonPath("$.content[0].ownerName").value("Managed Customer"));

        mvc.perform(patch("/api/admin/accounts/" + account.getId() + "/freeze").header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FROZEN"))
                .andExpect(jsonPath("$.freezeReason").value("ADMIN"));
        mvc.perform(patch("/api/admin/accounts/" + account.getId() + "/freeze").header("Authorization", token(admin)))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/admin/accounts?status=FROZEN").header("Authorization", token(admin)))
                .andExpect(jsonPath("$.totalElements", greaterThanOrEqualTo(1)));
        mvc.perform(get("/api/security/status").header("Authorization", token(customer)))
                .andExpect(jsonPath("$.warnings[0]").value(org.hamcrest.Matchers.containsString("frozen by SecureBank")));
        mvc.perform(patch("/api/admin/accounts/" + account.getId() + "/unfreeze").header("Authorization", token(admin)))
                .andExpect(jsonPath("$.status").value("ACTIVE"));
        mvc.perform(patch("/api/admin/accounts/" + account.getId() + "/unfreeze").header("Authorization", token(admin)))
                .andExpect(status().isConflict());

        mvc.perform(get("/api/admin/transactions?type=TRANSFER&status=SUCCESS&search=test").header("Authorization", token(admin)))
                .andExpect(status().isOk());
        mvc.perform(get("/api/admin/audit-logs?action=account_frozen&from=2026-06-01&to=2026-06-30&userEmail=admin")
                        .header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].action").value("ACCOUNT_FROZEN"));
    }

    @Test
    void confirmingAFlagFreezesTheAccountAndRejectsHeldTransfers() throws Exception {
        User admin = user("Admin Two", Role.ADMIN);
        User victim = user("Victim Flag");
        Account from = account(victim, "100000");
        Account mule = account(user("Mule Flag"), "0");
        payee(victim, mule, false);
        AccountFlag flag = flag(mule, FlagType.SUSPECTED_MULE, FlagStatus.OPEN);
        flag(mule, FlagType.COMMUNITY_REPORTED, FlagStatus.OPEN);
        transfer(victim, from, mule, "90000", 202);

        mvc.perform(get("/api/admin/fraud/flags?status=OPEN&type=SUSPECTED_MULE").header("Authorization", token(admin)))
                .andExpect(jsonPath("$.content[*].id", hasItem(flag.getId().intValue())));
        mvc.perform(get("/api/admin/fraud/held-transfers?status=HELD").header("Authorization", token(admin)))
                .andExpect(jsonPath("$.content[0].customerName").exists());

        mvc.perform(patch("/api/admin/fraud/flags/" + flag.getId()).header("Authorization", token(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"CONFIRM\",\"note\":\"Verified with bank partner\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));
        mvc.perform(patch("/api/admin/fraud/flags/" + flag.getId()).header("Authorization", token(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"DISMISS\"}"))
                .andExpect(status().isConflict());

        assertThat(reload(mule).getStatus()).isEqualTo(AccountStatus.FROZEN);
        assertThat(reload(from).getBalance()).isEqualByComparingTo("100000");
        assertThat(flags.findByAccountNumberAndStatus(mule.getAccountNumber(), FlagStatus.OPEN)).isEmpty();
        mvc.perform(patch("/api/admin/accounts/" + mule.getId() + "/unfreeze").header("Authorization", token(admin)))
                .andExpect(status().isConflict());

        mvc.perform(get("/api/admin/fraud/stats").header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amountProtected", greaterThanOrEqualTo(90000.0)))
                .andExpect(jsonPath("$.holdTrend.length()").value(7))
                .andExpect(jsonPath("$.riskDistribution.HIGH", greaterThanOrEqualTo(1)));
    }

    @Test
    void adminCanDismissFlagsRejectHoldsReviewReportsAndRunMuleDetection() throws Exception {
        User admin = user("Admin Three", Role.ADMIN);
        User victim = user("Victim Reject");
        Account from = account(victim, "100000");
        Account target = account(user("Target Reject"), "0");
        payee(victim, target, false);
        AccountFlag flag = flag(target, FlagType.COMMUNITY_REPORTED, FlagStatus.OPEN);
        String ref = body(transfer(victim, from, target, "90000", 202)).get("referenceId").asText();
        long holdId = holds.findByTransactionId(transactions.findByReferenceId(ref).orElseThrow().getId()).orElseThrow().getId();

        mvc.perform(patch("/api/admin/fraud/held-transfers/" + holdId + "/reject").header("Authorization", token(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"Customer confirmed scam on callback\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(HoldStatus.REJECTED_BY_ADMIN.name()));
        assertThat(reload(from).getBalance()).isEqualByComparingTo("100000");

        mvc.perform(patch("/api/admin/fraud/flags/" + flag.getId()).header("Authorization", token(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"action\":\"DISMISS\",\"note\":\"Duplicate reports\"}"))
                .andExpect(jsonPath("$.status").value("DISMISSED"));

        mvc.perform(post("/api/scam-reports").header("Authorization", token(victim)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"" + target.getAccountNumber() + "\",\"category\":\"KYC_UPDATE\","
                                + "\"description\":\"SMS asked me to update KYC through a link and pay a fee.\"}"))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/scam-reports/mine").header("Authorization", token(victim)))
                .andExpect(jsonPath("$[0].category").value("KYC_UPDATE"));
        mvc.perform(get("/api/admin/fraud/reports?search=" + target.getAccountNumber().substring(4)).header("Authorization", token(admin)))
                .andExpect(jsonPath("$.content[0].reporterName").value("Victim Reject"));
        mvc.perform(post("/api/admin/fraud/mule-detection/run").header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ranAt").exists());
    }
}
