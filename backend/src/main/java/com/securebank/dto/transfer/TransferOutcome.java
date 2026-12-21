package com.securebank.dto.transfer;

public enum TransferOutcome {
    /** Money has moved. */
    COMPLETED,
    /** Medium risk: the customer must confirm before anything happens. */
    CONFIRMATION_REQUIRED,
    /** High risk: funds are reserved during the cooling-off window. */
    HELD,
    /** Receiver is a confirmed mule account. Nothing moved. */
    BLOCKED,
    /** Cancelled by the customer, Panic Freeze or the bank. */
    CANCELLED,
    FAILED
}
