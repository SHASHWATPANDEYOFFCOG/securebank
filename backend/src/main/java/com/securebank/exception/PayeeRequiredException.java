package com.securebank.exception;

import org.springframework.http.HttpStatus;

public class PayeeRequiredException extends BusinessException {

    public PayeeRequiredException(String message) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, "PAYEE_REQUIRED", message);
    }
}
