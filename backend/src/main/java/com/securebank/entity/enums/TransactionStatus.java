package com.securebank.entity.enums;

public enum TransactionStatus {
    /** Medium-risk transfer waiting for the customer's step-up confirmation. No money has moved. */
    PENDING,
    SUCCESS,
    FAILED,
    /** High-risk transfer in its cooling-off window. Funds are reserved on the sender's account. */
    HELD,
    CANCELLED
}
