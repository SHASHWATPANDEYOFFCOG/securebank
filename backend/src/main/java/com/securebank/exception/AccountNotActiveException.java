package com.securebank.exception;

import org.springframework.http.HttpStatus;

public class AccountNotActiveException extends BusinessException {

    public AccountNotActiveException(String message) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, "ACCOUNT_NOT_ACTIVE", message);
    }
}
