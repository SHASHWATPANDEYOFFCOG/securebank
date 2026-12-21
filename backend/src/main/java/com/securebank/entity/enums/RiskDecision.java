package com.securebank.entity.enums;

public enum RiskDecision {
    ALLOWED,
    PENDING_CONFIRMATION,
    CONFIRMED_BY_USER,
    HELD,
    CANCELLED_BY_USER,
    BLOCKED,
    /** The customer never answered a medium-risk confirmation within the window. */
    EXPIRED
}
