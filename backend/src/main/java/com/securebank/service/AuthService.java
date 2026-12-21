package com.securebank.service;

import com.securebank.dto.auth.AuthResponse;
import com.securebank.dto.auth.LoginRequest;
import com.securebank.dto.auth.RegisterRequest;
import com.securebank.dto.auth.UserDto;

public interface AuthService {

    AuthResponse register(RegisterRequest request);

    AuthResponse login(LoginRequest request);

    UserDto me(String email);
}
