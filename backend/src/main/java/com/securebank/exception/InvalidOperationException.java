package com.securebank.exception;

import org.springframework.http.HttpStatus;

public class InvalidOperationException extends BusinessException {

    public InvalidOperationException(String message) {
        super(HttpStatus.CONFLICT, "INVALID_STATE", message);
    }
}
