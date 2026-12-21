package com.securebank.fraud;

import java.util.List;

/** Customer-facing copy used by Scam Shield responses. */
public final class ScamShieldMessages {

    public static final String CONFIRMED_MULE = "CONFIRMED_MULE";
    public static final String HELPLINE = "1930";
    public static final String REPORTING_URL = "https://cybercrime.gov.in";

    public static final List<String> SAFETY_TIPS = List.of(
            "Police, CBI, customs or RBI officers never ask you to transfer money to \"verify\" or \"clear\" your name.",
            "No genuine job asks you to pay a fee to get hired or to unlock your earnings.",
            "Your bank will never ask you to move money to a \"safe account\" or to update KYC through a link.",
            "Guaranteed high returns are a warning sign. Real investments carry risk and are never urgent.",
            "If someone is on the phone pressuring you right now, hang up and call a family member first."
    );

    private ScamShieldMessages() {
    }
}
