package com.securebank.controller;

import com.securebank.dto.common.MessageResponse;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.security.ChangePasswordRequest;
import com.securebank.dto.security.PanicFreezeResponse;
import com.securebank.dto.security.SecurityEventDto;
import com.securebank.dto.security.SecurityStatusDto;
import com.securebank.dto.security.UnfreezeRequest;
import com.securebank.dto.security.UnfreezeResponse;
import com.securebank.security.SecurityUtils;
import com.securebank.service.SecurityService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/security")
@RequiredArgsConstructor
@Tag(name = "Security center")
public class SecurityController {

    private final SecurityService securityService;

    @GetMapping("/status")
    @Operation(summary = "Account protection status, freeze state, recent sign-ins and active warnings")
    public SecurityStatusDto status() {
        return securityService.getStatus(SecurityUtils.currentUserEmail());
    }

    @PostMapping("/panic-freeze")
    @Operation(summary = "Freeze all my accounts and cancel held and pending transfers")
    public PanicFreezeResponse panicFreeze() {
        return securityService.panicFreeze(SecurityUtils.currentUserEmail());
    }

    @PostMapping("/unfreeze")
    @Operation(summary = "Lift Panic Freeze (requires password and confirmation)")
    public UnfreezeResponse unfreeze(@Valid @RequestBody UnfreezeRequest request) {
        return securityService.unfreeze(request, SecurityUtils.currentUserEmail());
    }

    @PostMapping("/change-password")
    @Operation(summary = "Change password")
    public MessageResponse changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        return securityService.changePassword(request, SecurityUtils.currentUserEmail());
    }

    @GetMapping("/events")
    @Operation(summary = "My security event history")
    public PageResponse<SecurityEventDto> events(@PageableDefault(size = 10) Pageable pageable) {
        return securityService.getEvents(SecurityUtils.currentUserEmail(), pageable);
    }
}
