package com.securebank.service.impl;

import com.securebank.audit.AuditAction;
import com.securebank.audit.AuditService;
import com.securebank.config.SecureBankProperties;
import com.securebank.dto.auth.AuthResponse;
import com.securebank.dto.auth.LoginRequest;
import com.securebank.dto.auth.RegisterRequest;
import com.securebank.dto.auth.UserDto;
import com.securebank.entity.User;
import com.securebank.entity.enums.Role;
import com.securebank.exception.DuplicateResourceException;
import com.securebank.mapper.UserMapper;
import com.securebank.repository.UserRepository;
import com.securebank.security.JwtService;
import com.securebank.service.AuthService;
import com.securebank.service.support.UserResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final UserMapper userMapper;
    private final UserResolver userResolver;
    private final AuditService auditService;
    private final SecureBankProperties properties;
    private final Clock clock;

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String email = normalise(request.email());
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new DuplicateResourceException("An account with this email already exists");
        }
        User user = userRepository.save(User.builder()
                .fullName(request.fullName().trim().replaceAll("\\s+", " "))
                .email(email)
                .password(passwordEncoder.encode(request.password()))
                .role(Role.CUSTOMER)
                .createdAt(clock.instant())
                .active(true)
                .timeZone(properties.getTransfer().getZoneId())
                .build());
        auditService.log(email, AuditAction.REGISTER, "User", user.getId(), "New customer registered");
        return tokenFor(user);
    }

    @Override
    public AuthResponse login(LoginRequest request) {
        String email = normalise(request.email());
        try {
            authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(email, request.password()));
        } catch (AuthenticationException ex) {
            auditService.log(email, AuditAction.LOGIN_FAILED, "User", null, "Failed sign-in attempt");
            throw new BadCredentialsException("Invalid email or password");
        }
        User user = userResolver.require(email);
        auditService.log(email, AuditAction.LOGIN_SUCCESS, "User", user.getId(), "Signed in");
        return tokenFor(user);
    }

    @Override
    @Transactional(readOnly = true)
    public UserDto me(String email) {
        return userMapper.toDto(userResolver.require(email));
    }

    private AuthResponse tokenFor(User user) {
        String token = jwtService.generateToken(user.getEmail(),
                Map.of("role", user.getRole().name(), "name", user.getFullName()));
        return new AuthResponse(token, "Bearer", jwtService.expiryFromNow(), userMapper.toDto(user));
    }

    private static String normalise(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
