package com.securebank.config;

import com.securebank.entity.*;
import com.securebank.entity.enums.*;
import com.securebank.fraud.MuleDetectionService;
import com.securebank.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import java.util.UUID;

/**
 * Demo data for a fresh database. Builds a realistic history so every Scam Shield scenario in DEMO.md works:
 * <ul>
 *     <li>Priya has months of small, regular transfers, the baseline for AMOUNT_SPIKE</li>
 *     <li>Ankit's account has three community scam reports from different customers (open flag)</li>
 *     <li>Vikram's account received money from five people and forwarded most of it within an hour; the
 *         mule-detection job flags it at startup</li>
 *     <li>A week of past Scam Shield decisions so the admin fraud dashboard has history</li>
 * </ul>
 * Runs only when the database has no users and {@code securebank.seed.enabled=true}.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "securebank.seed.enabled", havingValue = "true")
public class DataSeeder implements ApplicationRunner {

    static final String CUSTOMER_PASSWORD = "Customer@123";
    static final String ADMIN_PASSWORD = "Admin@123";

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final PayeeRepository payeeRepository;
    private final RiskAssessmentRepository riskAssessmentRepository;
    private final HeldTransferRepository heldTransferRepository;
    private final ScamReportRepository scamReportRepository;
    private final AccountFlagRepository accountFlagRepository;
    private final AuditLogRepository auditLogRepository;
    private final MuleDetectionService muleDetectionService;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    private final Random random = new Random(7);
    private Instant now;
    private String customerHash;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (userRepository.count() > 0) {
            log.info("Database already has users; skipping demo seed");
            return;
        }
        now = clock.instant();
        customerHash = passwordEncoder.encode(CUSTOMER_PASSWORD);

        // ---------------------------------------------------------------- people
        user("Meera Iyer", "admin@securebank.dev", Role.ADMIN, passwordEncoder.encode(ADMIN_PASSWORD), 400);
        User priya = user("Priya Sharma", "priya@securebank.dev", Role.CUSTOMER, customerHash, 220);
        User rahul = user("Rahul Verma", "rahul@securebank.dev", Role.CUSTOMER, customerHash, 260);
        User kavya = user("Kavya Iyer", "kavya@securebank.dev", Role.CUSTOMER, customerHash, 180);
        User neha = user("Neha Gupta", "neha@securebank.dev", Role.CUSTOMER, customerHash, 300);
        User arjun = user("Arjun Nair", "arjun@securebank.dev", Role.CUSTOMER, customerHash, 240);
        User sanjay = user("Sanjay Patel", "sanjay@securebank.dev", Role.CUSTOMER, customerHash, 210);
        User ananya = user("Ananya Rao", "ananya@securebank.dev", Role.CUSTOMER, customerHash, 150);
        User employer = user("Lumen Analytics Pvt Ltd", "payroll@lumen-analytics.dev", Role.CUSTOMER, customerHash, 900);
        User landlord = user("Suresh Menon", "suresh@securebank.dev", Role.CUSTOMER, customerHash, 700);
        User ankit = user("Ankit Malhotra", "ankit.m@securebank.dev", Role.CUSTOMER, customerHash, 40);
        User vikram = user("Vikram Rao", "vikram.r@securebank.dev", Role.CUSTOMER, customerHash, 25);
        User deepak = user("Deepak Sinha", "deepak.s@securebank.dev", Role.CUSTOMER, customerHash, 20);
        priya.setPasswordChangedAt(daysAgo(150));

        // ---------------------------------------------------------------- accounts
        Account priyaSavings = account("502100001001", AccountType.SAVINGS, priya, 220, "150000");
        Account priyaCurrent = account("502100001002", AccountType.CURRENT, priya, 200, "60000");
        Account rahulSavings = account("502100002001", AccountType.SAVINGS, rahul, 260, "90000");
        Account kavyaSavings = account("502100003001", AccountType.SAVINGS, kavya, 180, "120000");
        Account nehaSavings = account("502100004001", AccountType.SAVINGS, neha, 300, "180000");
        Account arjunSavings = account("502100005001", AccountType.SAVINGS, arjun, 240, "110000");
        Account sanjaySavings = account("502100006001", AccountType.SAVINGS, sanjay, 210, "140000");
        Account ananyaSavings = account("502100007001", AccountType.SAVINGS, ananya, 150, "160000");
        Account employerCurrent = account("502100008001", AccountType.CURRENT, employer, 900, "25000000");
        Account landlordSavings = account("502100008002", AccountType.SAVINGS, landlord, 700, "300000");
        Account ankitSavings = account("502100009001", AccountType.SAVINGS, ankit, 40, "2000");
        Account vikramSavings = account("502100009002", AccountType.SAVINGS, vikram, 25, "3000");
        Account deepakSavings = account("502100009003", AccountType.SAVINGS, deepak, 20, "1000");

        // ---------------------------------------------------------------- payees
        payee(priya, rahulSavings, "Rahul (flatmate)", 200, 175);
        payee(priya, landlordSavings, "Suresh Menon (rent)", 190, 184);
        payee(rahul, priyaSavings, "Priya", 200, 120);
        payee(sanjay, rahulSavings, "Rahul Verma", 30, 5);
        payee(ananya, landlordSavings, "Suresh uncle", 20, 1);

        // ---------------------------------------------------------------- Priya's normal life (AMOUNT_SPIKE baseline)
        for (int m = 0; m < 6; m++) {
            transfer(employerCurrent, priyaSavings, "85000", daysAgo(m * 30 + 2).plus(Duration.ofHours(4)), "Salary - Lumen Analytics", employer);
            transfer(priyaSavings, landlordSavings, "18000", daysAgo(m * 30 + 4).plus(Duration.ofHours(6)), "Rent", priya);
        }
        for (int d = 172; d >= 3; d -= 3 + random.nextInt(4)) {
            String amount = String.valueOf(700 + random.nextInt(18) * 100);
            transfer(priyaSavings, rahulSavings, amount, daysAgo(d).plus(Duration.ofHours(5 + random.nextInt(8))),
                    pick("Groceries split", "Electricity share", "Dinner", "Wi-Fi bill", "Cab share", "Movie tickets"), priya);
        }
        transfer(priyaSavings, priyaCurrent, "20000", daysAgo(60).plus(Duration.ofHours(7)), "Move to current account", priya);
        transfer(priyaSavings, priyaCurrent, "15000", daysAgo(18).plus(Duration.ofHours(7)), "Move to current account", priya);
        transfer(rahulSavings, priyaSavings, "4500", daysAgo(40).plus(Duration.ofHours(9)), "Trip refund", rahul);
        transfer(rahulSavings, priyaSavings, "2200", daysAgo(12).plus(Duration.ofHours(9)), "Concert tickets", rahul);
        for (int m = 0; m < 6; m++) {
            transfer(employerCurrent, rahulSavings, "72000", daysAgo(m * 30 + 2).plus(Duration.ofHours(4)), "Salary - Lumen Analytics", employer);
        }

        // ---------------------------------------------------------------- community reports against Ankit
        report(neha, ankitSavings, ScamCategory.FAKE_JOB,
                "Messaged me on WhatsApp offering a part-time 'like videos' job and asked for a Rs. 5,000 registration fee to this account.", 6);
        report(arjun, ankitSavings, ScamCategory.INVESTMENT,
                "Telegram group promised 30% weekly returns on crypto trading. Asked to deposit to this account first.", 4);
        report(ananya, ankitSavings, ScamCategory.DIGITAL_ARREST,
                "Caller claiming to be from the CBI said my Aadhaar was linked to a parcel with drugs and demanded a 'verification deposit'.", 2);
        accountFlagRepository.save(AccountFlag.builder()
                .accountNumber(ankitSavings.getAccountNumber())
                .flagType(FlagType.COMMUNITY_REPORTED)
                .reportCount(3)
                .reason("Reported as a scam by 3 different customers")
                .flaggedAt(daysAgo(2))
                .status(FlagStatus.OPEN)
                .build());

        // ---------------------------------------------------------------- past Scam Shield decisions (admin dashboard history)
        riskEvent(nehaSavings, ankitSavings, "60000", daysAgo(3).minus(Duration.ofHours(1)), neha, "Processing fee",
                RiskDecision.CANCELLED_BY_USER, HoldStatus.CANCELLED,
                rule("NEW_PAYEE", 25, "This is your first payment to this person."),
                rule("AMOUNT_SPIKE", 25, "This is 9x more than you usually send."),
                rule("ODD_HOURS", 15, "Transfers at this hour are often linked to scams."),
                rule("BALANCE_DRAIN", 20, "This will empty most of your account."));
        riskEvent(arjunSavings, ankitSavings, "38000", daysAgo(2).plus(Duration.ofHours(3)), arjun, "Trading deposit",
                RiskDecision.CANCELLED_BY_USER, null,
                rule("NEW_PAYEE", 25, "This is your first payment to this person."),
                rule("AMOUNT_SPIKE", 25, "This is 7x more than you usually send."));
        riskEvent(sanjaySavings, rahulSavings, "22000", daysAgo(5).plus(Duration.ofHours(6)), sanjay, "Laptop",
                RiskDecision.CONFIRMED_BY_USER, null,
                rule("NEW_PAYEE", 25, "This is your first payment to this person."),
                rule("BALANCE_DRAIN", 20, "This will empty most of your account."));
        riskEvent(ananyaSavings, landlordSavings, "75000", daysAgo(1).plus(Duration.ofHours(2)), ananya, "Hospital bill for uncle",
                RiskDecision.HELD, HoldStatus.RELEASED,
                rule("NEW_PAYEE", 25, "This is your first payment to this person."),
                rule("AMOUNT_SPIKE", 25, "This is 11x more than you usually send."),
                rule("BALANCE_DRAIN", 20, "This will empty most of your account."));
        riskEvent(kavyaSavings, rahulSavings, "6000", daysAgo(4).plus(Duration.ofHours(5)), kavya, "Birthday gift",
                RiskDecision.ALLOWED, null,
                rule("NEW_PAYEE", 25, "This is your first payment to this person."));

        // ---------------------------------------------------------------- mule pattern: fan-in, then fast-out
        transfer(nehaSavings, vikramSavings, "12000", hoursAgo(7), "Refundable job deposit", neha);
        transfer(arjunSavings, vikramSavings, "9500", hoursAgo(6.5), "Investment slot", arjun);
        transfer(sanjaySavings, vikramSavings, "14000", hoursAgo(6), "Parcel customs fee", sanjay);
        transfer(kavyaSavings, vikramSavings, "11000", hoursAgo(5), "KYC re-verification", kavya);
        transfer(ananyaSavings, vikramSavings, "10500", hoursAgo(4.5), "Loan processing", ananya);
        transfer(vikramSavings, deepakSavings, "48500", hoursAgo(4), "Transfer", vikram);
        muleDetectionService.detect();

        auditLogRepository.save(AuditLog.builder()
                .userEmail("system")
                .action("DEMO_DATA_SEEDED")
                .entityType("System")
                .details("Demo customers, accounts, history and Scam Shield scenarios created")
                .ipAddress("system")
                .timestamp(now)
                .build());
        log.info("Seeded demo data: {} users, {} accounts, {} transactions",
                userRepository.count(), accountRepository.count(), transactionRepository.count());
    }

    // ------------------------------------------------------------------ builders

    private User user(String name, String email, Role role, String passwordHash, int ageDays) {
        return userRepository.save(User.builder()
                .fullName(name)
                .email(email)
                .password(passwordHash)
                .role(role)
                .createdAt(daysAgo(ageDays))
                .active(true)
                .timeZone("Asia/Kolkata")
                .build());
    }

    private Account account(String number, AccountType type, User owner, int ageDays, String openingDeposit) {
        Account account = accountRepository.save(Account.builder()
                .accountNumber(number)
                .accountType(type)
                .balance(BigDecimal.ZERO)
                .status(AccountStatus.ACTIVE)
                .owner(owner)
                .createdAt(daysAgo(ageDays))
                .build());
        BigDecimal amount = new BigDecimal(openingDeposit);
        account.credit(amount);
        transactionRepository.save(Transaction.builder()
                .referenceId(UUID.randomUUID().toString())
                .toAccount(account)
                .amount(amount.setScale(2))
                .type(TransactionType.DEPOSIT)
                .status(TransactionStatus.SUCCESS)
                .description("Opening deposit")
                .initiatedBy(owner)
                .timestamp(daysAgo(ageDays))
                .completedAt(daysAgo(ageDays))
                .build());
        return account;
    }

    private void payee(User owner, Account target, String nickname, int addedDaysAgo, Integer firstPaidDaysAgo) {
        payeeRepository.save(Payee.builder()
                .owner(owner)
                .payeeAccountNumber(target.getAccountNumber())
                .nickname(nickname)
                .verifiedName(target.getOwner().getFullName())
                .addedAt(daysAgo(addedDaysAgo))
                .firstTransferAt(firstPaidDaysAgo == null ? null : daysAgo(firstPaidDaysAgo))
                .build());
    }

    /** A completed, low-risk transfer with its ALLOWED assessment. */
    private Transaction transfer(Account from, Account to, String amount, Instant when, String description, User by) {
        BigDecimal value = new BigDecimal(amount).setScale(2);
        from.debit(value);
        to.credit(value);
        Transaction tx = transactionRepository.save(Transaction.builder()
                .referenceId(UUID.randomUUID().toString())
                .fromAccount(from)
                .toAccount(to)
                .amount(value)
                .type(TransactionType.TRANSFER)
                .status(TransactionStatus.SUCCESS)
                .description(description)
                .initiatedBy(by)
                .timestamp(when)
                .completedAt(when)
                .build());
        riskAssessmentRepository.save(RiskAssessment.builder()
                .transaction(tx)
                .riskScore(0)
                .riskLevel(RiskLevel.LOW)
                .decision(RiskDecision.ALLOWED)
                .createdAt(when)
                .build());
        return tx;
    }

    /** A past transfer that Scam Shield scored above LOW, with the outcome the customer chose. */
    private void riskEvent(Account from, Account to, String amount, Instant when, User by, String description,
                           RiskDecision decision, HoldStatus holdStatus, TriggeredRule... rules) {
        BigDecimal value = new BigDecimal(amount).setScale(2);
        int score = Math.min(100, java.util.Arrays.stream(rules).mapToInt(TriggeredRule::getScore).sum());
        RiskLevel level = RiskLevel.fromScore(score, 30, 70);
        boolean completes = decision == RiskDecision.CONFIRMED_BY_USER || decision == RiskDecision.ALLOWED
                || holdStatus == HoldStatus.RELEASED;
        if (completes) {
            from.debit(value);
            to.credit(value);
        }
        Instant resolved = holdStatus == null ? when.plus(Duration.ofMinutes(2)) : when.plus(Duration.ofMinutes(holdStatus == HoldStatus.RELEASED ? 30 : 9));
        Transaction tx = transactionRepository.save(Transaction.builder()
                .referenceId(UUID.randomUUID().toString())
                .fromAccount(from)
                .toAccount(to)
                .amount(value)
                .type(TransactionType.TRANSFER)
                .status(completes ? TransactionStatus.SUCCESS : TransactionStatus.CANCELLED)
                .description(description)
                .failureReason(completes ? null : holdStatus != null
                        ? "Cancelled by customer during the cooling-off period"
                        : "Cancelled by customer at the Scam Shield warning")
                .initiatedBy(by)
                .timestamp(when)
                .completedAt(resolved)
                .build());
        RiskAssessment ra = riskAssessmentRepository.save(RiskAssessment.builder()
                .transaction(tx)
                .riskScore(score)
                .riskLevel(level)
                .triggeredRules(new ArrayList<>(List.of(rules)))
                .decision(decision)
                .createdAt(when)
                .build());
        if (holdStatus != null) {
            heldTransferRepository.save(HeldTransfer.builder()
                    .transaction(tx)
                    .riskAssessment(ra)
                    .heldAt(when)
                    .holdUntil(when.plus(Duration.ofMinutes(30)))
                    .status(holdStatus)
                    .resolvedAt(resolved)
                    .resolvedBy(holdStatus == HoldStatus.RELEASED ? "system" : by.getEmail())
                    .resolutionNote(holdStatus == HoldStatus.RELEASED
                            ? "Cooling-off period ended without cancellation"
                            : "Cancelled by customer during the cooling-off period")
                    .build());
        }
    }

    private void report(User reporter, Account target, ScamCategory category, String description, int daysAgo) {
        scamReportRepository.save(ScamReport.builder()
                .reportedAccountNumber(target.getAccountNumber())
                .reportedBy(reporter)
                .category(category)
                .description(description)
                .createdAt(daysAgo(daysAgo))
                .build());
    }

    private static TriggeredRule rule(String code, int score, String reason) {
        return new TriggeredRule(code, score, reason);
    }

    private String pick(String... options) {
        return options[random.nextInt(options.length)];
    }

    private Instant daysAgo(int days) {
        return now.minus(Duration.ofDays(days));
    }

    private Instant hoursAgo(double hours) {
        return now.minus(Duration.ofMinutes((long) (hours * 60)));
    }
}
