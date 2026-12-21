package com.securebank.entity.enums;

public enum RiskLevel {
    LOW,
    MEDIUM,
    HIGH;

    /** LOW below {@code medium}, MEDIUM from {@code medium} to {@code high - 1}, HIGH from {@code high}. */
    public static RiskLevel fromScore(int score, int medium, int high) {
        if (score >= high) {
            return HIGH;
        }
        if (score >= medium) {
            return MEDIUM;
        }
        return LOW;
    }
}
