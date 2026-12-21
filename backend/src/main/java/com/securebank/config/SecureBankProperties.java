package com.securebank.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.math.BigDecimal;
import java.util.List;

/** Typed view of the {@code securebank.*} block in application.yml. */
@Data
@ConfigurationProperties(prefix = "securebank")
public class SecureBankProperties {

    private Jwt jwt = new Jwt();
    private Cors cors = new Cors();
    private Seed seed = new Seed();
    private Transfer transfer = new Transfer();
    private ScamShield scamShield = new ScamShield();

    @Data
    public static class Jwt {
        private String secret;
        private long expirationMs = 3_600_000;
    }

    @Data
    public static class Cors {
        private List<String> allowedOrigins = List.of("http://localhost:4200");
    }

    @Data
    public static class Seed {
        private boolean enabled = true;
    }

    @Data
    public static class Transfer {
        private BigDecimal dailyLimit = new BigDecimal("200000");
        private String zoneId = "Asia/Kolkata";
    }

    @Data
    public static class ScamShield {
        private int mediumThreshold = 30;
        private int highThreshold = 70;
        private int coolingOffMinutes = 30;
        private int confirmationWindowMinutes = 15;
        private int communityReportThreshold = 3;
        private Weights weights = new Weights();
        private Rules rules = new Rules();
        private Mule mule = new Mule();
    }

    @Data
    public static class Weights {
        private int newPayee = 25;
        private int amountSpike = 25;
        private int velocity = 20;
        private int oddHours = 15;
        private int balanceDrain = 20;
        private int recentSecurityChange = 20;
        private int flaggedReceiver = 40;
    }

    @Data
    public static class Rules {
        private int newPayeeHours = 24;
        private int amountSpikeMultiplier = 3;
        private int amountSpikeLookbackDays = 90;
        private int amountSpikeMinHistory = 3;
        private int velocityMaxTransfers = 3;
        private int velocityWindowMinutes = 10;
        private int oddHoursStart = 0;
        private int oddHoursEnd = 5;
        private int balanceDrainPercent = 80;
        private int securityChangeHours = 24;
    }

    @Data
    public static class Mule {
        private int minUniqueSenders = 5;
        private int inflowWindowHours = 24;
        private int outflowWindowHours = 2;
        private int outflowPercent = 80;
    }
}
