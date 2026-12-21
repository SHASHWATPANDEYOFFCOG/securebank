package com.securebank.service;

import com.securebank.dto.common.MessageResponse;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.security.ChangePasswordRequest;
import com.securebank.dto.security.PanicFreezeResponse;
import com.securebank.dto.security.SecurityEventDto;
import com.securebank.dto.security.SecurityStatusDto;
import com.securebank.dto.security.UnfreezeRequest;
import com.securebank.dto.security.UnfreezeResponse;
import org.springframework.data.domain.Pageable;

public interface SecurityService {

    SecurityStatusDto getStatus(String email);

    /** Freezes every account the customer owns and cancels their held and pending transfers. */
    PanicFreezeResponse panicFreeze(String email);

    /** Lifts a Panic Freeze after re-checking the password. Bank-imposed freezes stay in place. */
    UnfreezeResponse unfreeze(UnfreezeRequest request, String email);

    MessageResponse changePassword(ChangePasswordRequest request, String email);

    PageResponse<SecurityEventDto> getEvents(String email, Pageable pageable);
}
