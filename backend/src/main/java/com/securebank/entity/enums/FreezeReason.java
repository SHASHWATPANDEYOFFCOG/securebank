package com.securebank.entity.enums;

/** Why an account was frozen. Only PANIC freezes can be lifted by the customer. */
public enum FreezeReason {
    PANIC,
    ADMIN,
    FRAUD_CONFIRMED
}
