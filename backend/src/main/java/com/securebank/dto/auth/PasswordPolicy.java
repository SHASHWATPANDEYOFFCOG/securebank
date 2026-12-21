package com.securebank.dto.auth;

/** Strong-password rule shared by registration and password change. */
public final class PasswordPolicy {

    public static final String REGEX = "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,64}$";
    public static final String MESSAGE =
            "Password must be 8-64 characters and include upper and lower case letters, a number and a symbol";

    private PasswordPolicy() {
    }
}
