package com.securebank.fraud.rules;

import com.securebank.config.SecureBankProperties;
import com.securebank.fraud.FraudRule;
import com.securebank.fraud.RiskContext;
import com.securebank.fraud.RuleResult;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.DateTimeException;
import java.time.ZoneId;

/** Transfer made late at night in the customer's own time zone. */
@Component
@RequiredArgsConstructor
public class OddHoursRule implements FraudRule {

    public static final String CODE = "ODD_HOURS";

    private final SecureBankProperties properties;

    @Override
    public String code() {
        return CODE;
    }

    @Override
    public String name() {
        return "Late-night transfer";
    }

    @Override
    public String description() {
        SecureBankProperties.Rules rules = properties.getScamShield().getRules();
        return String.format("Transfer made between %02d:00 and %02d:00 in your time zone.",
                rules.getOddHoursStart(), rules.getOddHoursEnd());
    }

    @Override
    public int weight() {
        return properties.getScamShield().getWeights().getOddHours();
    }

    @Override
    public RuleResult evaluate(RiskContext context) {
        SecureBankProperties.Rules rules = properties.getScamShield().getRules();
        int hour = context.now().atZone(zoneOf(context.user().getTimeZone())).getHour();
        if (hour >= rules.getOddHoursStart() && hour < rules.getOddHoursEnd()) {
            return RuleResult.triggered(CODE, weight(), "Transfers at this hour are often linked to scams.");
        }
        return RuleResult.notTriggered(CODE);
    }

    private ZoneId zoneOf(String zone) {
        try {
            return ZoneId.of(zone == null ? properties.getTransfer().getZoneId() : zone);
        } catch (DateTimeException ex) {
            return ZoneId.of(properties.getTransfer().getZoneId());
        }
    }
}
