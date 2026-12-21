package com.securebank.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.securebank.entity.Account;
import com.securebank.entity.AccountFlag;
import com.securebank.entity.Payee;
import com.securebank.entity.User;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.AccountType;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.entity.enums.Role;
import com.securebank.repository.AccountFlagRepository;
import com.securebank.repository.AccountRepository;
import com.securebank.repository.HeldTransferRepository;
import com.securebank.repository.PayeeRepository;
import com.securebank.repository.TransactionRepository;
import com.securebank.repository.UserRepository;
import com.securebank.security.JwtService;
import com.securebank.support.MutableClock;
import com.securebank.support.TestClockConfig;
import org.junit.jupiter.api.BeforeEach;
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
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Shared Spring context and fixtures for HTTP-level tests against H2. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestClockConfig.class)
abstract class IntegrationTestBase {

    private static final AtomicLong NUMBERS = new AtomicLong(700_000_000_000L);

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper json;
    @Autowired protected MutableClock clock;
    @Autowired protected JwtService jwtService;
    @Autowired protected PasswordEncoder passwordEncoder;
    @Autowired protected UserRepository users;
    @Autowired protected AccountRepository accounts;
    @Autowired protected PayeeRepository payees;
    @Autowired protected AccountFlagRepository flags;
    @Autowired protected TransactionRepository transactions;
    @Autowired protected HeldTransferRepository holds;

    @BeforeEach
    void resetClock() {
        clock.set(TestClockConfig.START);
    }

    protected User user(String name) {
        return user(name, Role.CUSTOMER);
    }

    protected User user(String name, Role role) {
        return users.save(User.builder()
                .fullName(name)
                .email(name.toLowerCase().replace(' ', '.') + "-" + UUID.randomUUID() + "@test.dev")
                .password(passwordEncoder.encode("Customer@123"))
                .role(role)
                .createdAt(clock.instant().minus(Duration.ofDays(365)))
                .timeZone("Asia/Kolkata")
                .build());
    }

    protected Account account(User owner, String balance) {
        return accounts.save(Account.builder()
                .accountNumber(String.valueOf(NUMBERS.incrementAndGet()))
                .accountType(AccountType.SAVINGS)
                .balance(new BigDecimal(balance))
                .status(AccountStatus.ACTIVE)
                .owner(owner)
                .createdAt(clock.instant().minus(Duration.ofDays(300)))
                .build());
    }

    protected void payee(User owner, Account target, boolean established) {
        Instant now = clock.instant();
        payees.save(Payee.builder()
                .owner(owner)
                .payeeAccountNumber(target.getAccountNumber())
                .nickname("Payee")
                .verifiedName(target.getOwner().getFullName())
                .addedAt(established ? now.minus(Duration.ofDays(100)) : now.minus(Duration.ofHours(1)))
                .firstTransferAt(established ? now.minus(Duration.ofDays(90)) : null)
                .build());
    }

    protected AccountFlag flag(Account target, FlagType type, FlagStatus status) {
        return flags.save(AccountFlag.builder().accountNumber(target.getAccountNumber()).flagType(type).reportCount(3)
                .reason("test").flaggedAt(clock.instant()).status(status).build());
    }

    protected String token(User user) {
        return "Bearer " + jwtService.generateToken(user.getEmail(), Map.of("role", user.getRole().name()));
    }

    protected MvcResult transfer(User sender, Account from, Account to, String amount, int expectedStatus) throws Exception {
        String body = json.writeValueAsString(Map.of("fromAccountNumber", from.getAccountNumber(),
                "toAccountNumber", to.getAccountNumber(), "amount", new BigDecimal(amount), "description", "test"));
        return mvc.perform(post("/api/transfers").header("Authorization", token(sender))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().is(expectedStatus))
                .andReturn();
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    protected Account reload(Account account) {
        return accounts.findById(account.getId()).orElseThrow();
    }
}
