package com.securebank.controller;

import com.securebank.dto.payee.AddPayeeRequest;
import com.securebank.dto.payee.PayeeDto;
import com.securebank.dto.payee.PayeeLookupResponse;
import com.securebank.security.SecurityUtils;
import com.securebank.service.PayeeService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Validated
@RestController
@RequestMapping("/api/payees")
@RequiredArgsConstructor
@Tag(name = "Payees")
public class PayeeController {

    private final PayeeService payeeService;

    @GetMapping
    @Operation(summary = "My saved payees")
    public List<PayeeDto> list() {
        return payeeService.getMyPayees(SecurityUtils.currentUserEmail());
    }

    @GetMapping("/lookup")
    @Operation(summary = "Masked verified holder name for an account number, so the customer can confirm the payee")
    public PayeeLookupResponse lookup(
            @RequestParam @Pattern(regexp = "\\d{12}", message = "Account numbers have 12 digits") String accountNumber) {
        return payeeService.lookup(accountNumber, SecurityUtils.currentUserEmail());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Save a payee")
    public PayeeDto add(@Valid @RequestBody AddPayeeRequest request) {
        return payeeService.addPayee(request, SecurityUtils.currentUserEmail());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Remove a payee")
    public void remove(@PathVariable Long id) {
        payeeService.removePayee(id, SecurityUtils.currentUserEmail());
    }
}
