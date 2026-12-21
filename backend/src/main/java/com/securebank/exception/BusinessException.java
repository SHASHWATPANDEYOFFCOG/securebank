package com.securebank.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** Base class for expected, user-facing failures. Each subclass fixes its HTTP status and error code. */
@Getter
public abstract class BusinessException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    protected BusinessException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}
