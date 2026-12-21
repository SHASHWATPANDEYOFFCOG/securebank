package com.securebank.exception;

import org.springframework.http.HttpStatus;

public class InvalidPasswordException extends BusinessException {

    public InvalidPasswordException(String message) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_PASSWORD", message);
    }
}
