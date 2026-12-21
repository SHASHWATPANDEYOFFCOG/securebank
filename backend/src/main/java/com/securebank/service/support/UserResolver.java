package com.securebank.service.support;

import com.securebank.entity.User;
import com.securebank.exception.UnauthorizedAccessException;
import com.securebank.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Loads the authenticated caller's {@link User} entity from the email in their JWT. */
@Component
@RequiredArgsConstructor
public class UserResolver {

    private final UserRepository userRepository;

    public User require(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .filter(User::isActive)
                .orElseThrow(() -> new UnauthorizedAccessException("Your session is no longer valid. Please sign in again."));
    }
}
