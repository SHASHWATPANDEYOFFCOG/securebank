package com.securebank.util;

import java.util.Arrays;
import java.util.stream.Collectors;

/** Masks personal data before it leaves the API. */
public final class MaskingUtils {

    private MaskingUtils() {
    }

    /** {@code 502100001001 -> ****1001}. */
    public static String maskAccountNumber(String accountNumber) {
        if (accountNumber == null || accountNumber.length() < 4) {
            return accountNumber;
        }
        return "****" + accountNumber.substring(accountNumber.length() - 4);
    }

    /**
     * {@code Rajesh Kumar -> R****h K****r}. A fixed number of stars hides the name's length;
     * one- and two-letter parts keep only their first letter.
     */
    public static String maskName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return fullName;
        }
        return Arrays.stream(fullName.trim().split("\\s+"))
                .map(MaskingUtils::maskWord)
                .collect(Collectors.joining(" "));
    }

    private static String maskWord(String word) {
        if (word.length() <= 2) {
            return word.charAt(0) + "*";
        }
        return word.charAt(0) + "****" + word.charAt(word.length() - 1);
    }
}
