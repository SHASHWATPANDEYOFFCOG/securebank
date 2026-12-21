package com.securebank.util;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.util.Locale;

public final class MoneyUtils {

    private static final Locale INDIA = Locale.forLanguageTag("en-IN");

    private MoneyUtils() {
    }

    public static BigDecimal scale(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_EVEN);
    }

    /** {@code 95000 -> "Rs. 95,000.00"} in the Indian digit grouping. ASCII-only so it renders in PDF base fonts. */
    public static String formatInr(BigDecimal amount) {
        NumberFormat format = NumberFormat.getNumberInstance(INDIA);
        format.setMinimumFractionDigits(2);
        format.setMaximumFractionDigits(2);
        return "Rs. " + format.format(amount);
    }
}
