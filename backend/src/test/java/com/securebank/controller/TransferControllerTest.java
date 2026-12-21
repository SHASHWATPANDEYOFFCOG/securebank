package com.securebank.controller;

import com.securebank.dto.transfer.RiskAssessmentDto;
import com.securebank.dto.transfer.TransferOutcome;
import com.securebank.dto.transfer.TransferResponse;
import com.securebank.dto.transfer.TriggeredRuleDto;
import com.securebank.entity.enums.RiskDecision;
import com.securebank.entity.enums.RiskLevel;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.exception.InsufficientBalanceException;
import com.securebank.security.JwtService;
import com.securebank.service.TransferService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TransferController.class)
@AutoConfigureMockMvc(addFilters = false)
@WithMockUser(username = TransferControllerTest.EMAIL)
class TransferControllerTest {

    static final String EMAIL = "priya@securebank.dev";
    private static final String BODY = """
            {"fromAccountNumber":"502100001001","toAccountNumber":"502100002001","amount":500.00,"description":"Rent"}
            """;

    @Autowired MockMvc mvc;
    @MockBean TransferService transferService;
    @MockBean JwtService jwtService;
    @MockBean UserDetailsService userDetailsService;

    private TransferResponse response(TransferOutcome outcome, TransactionStatus status, RiskLevel level) {
        RiskAssessmentDto risk = new RiskAssessmentDto(level == RiskLevel.LOW ? 0 : 50, level, RiskDecision.ALLOWED,
                List.of(new TriggeredRuleDto("NEW_PAYEE", "New payee", 25, "This is your first payment to this person.")),
                Instant.now());
        return new TransferResponse(outcome, "ref-1", status, new BigDecimal("500.00"), "****1001", "****2001",
                "R****l V****a", "Rent", Instant.now(), "msg", risk, null, null, null, null);
    }

    @Test
    void completedTransferReturns200() throws Exception {
        when(transferService.transfer(any(), eq(EMAIL))).thenReturn(response(TransferOutcome.COMPLETED, TransactionStatus.SUCCESS, RiskLevel.LOW));
        mvc.perform(post("/api/transfers").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("COMPLETED"))
                .andExpect(jsonPath("$.risk.level").value("LOW"));
    }

    @Test
    void mediumRiskReturns202WithReasons() throws Exception {
        when(transferService.transfer(any(), eq(EMAIL))).thenReturn(response(TransferOutcome.CONFIRMATION_REQUIRED, TransactionStatus.PENDING, RiskLevel.MEDIUM));
        mvc.perform(post("/api/transfers").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.outcome").value("CONFIRMATION_REQUIRED"))
                .andExpect(jsonPath("$.risk.rules[0].reason").value("This is your first payment to this person."));
    }

    @Test
    void heldTransferReturns202() throws Exception {
        when(transferService.transfer(any(), eq(EMAIL))).thenReturn(response(TransferOutcome.HELD, TransactionStatus.HELD, RiskLevel.HIGH));
        mvc.perform(post("/api/transfers").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.outcome").value("HELD"));
    }

    @Test
    void blockedTransferReturns403WithTheAssessment() throws Exception {
        when(transferService.transfer(any(), eq(EMAIL))).thenReturn(response(TransferOutcome.BLOCKED, TransactionStatus.FAILED, RiskLevel.HIGH));
        mvc.perform(post("/api/transfers").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.outcome").value("BLOCKED"));
    }

    @Test
    void invalidRequestReturns400WithFieldErrors() throws Exception {
        String bad = """
                {"fromAccountNumber":"123","toAccountNumber":"502100002001","amount":0}
                """;
        mvc.perform(post("/api/transfers").contentType(MediaType.APPLICATION_JSON).content(bad))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors.fromAccountNumber").exists())
                .andExpect(jsonPath("$.fieldErrors.amount").exists())
                .andExpect(jsonPath("$.path").value("/api/transfers"));
        verify(transferService, never()).transfer(any(), any());
    }

    @Test
    void businessErrorsUseTheStandardErrorShape() throws Exception {
        when(transferService.transfer(any(), eq(EMAIL))).thenThrow(new InsufficientBalanceException("Insufficient balance"));
        mvc.perform(post("/api/transfers").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.status").value(422))
                .andExpect(jsonPath("$.error").value("Unprocessable Entity"))
                .andExpect(jsonPath("$.message").value("Insufficient balance"))
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_BALANCE"))
                .andExpect(jsonPath("$.timestamp").exists());
    }

    @Test
    void confirmationRequiresTheAcknowledgement() throws Exception {
        mvc.perform(post("/api/transfers/ref-1/confirm").contentType(MediaType.APPLICATION_JSON).content("{\"acknowledged\":false}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.acknowledged").exists());
        verify(transferService, never()).confirm(any(), any());
    }

    @Test
    void confirmWithAcknowledgementCallsTheService() throws Exception {
        when(transferService.confirm("ref-1", EMAIL)).thenReturn(response(TransferOutcome.COMPLETED, TransactionStatus.SUCCESS, RiskLevel.MEDIUM));
        mvc.perform(post("/api/transfers/ref-1/confirm").contentType(MediaType.APPLICATION_JSON).content("{\"acknowledged\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.outcome").value("COMPLETED"));
    }

    @Test
    void cancelAndHeldListAreExposed() throws Exception {
        when(transferService.cancel("ref-1", EMAIL)).thenReturn(response(TransferOutcome.CANCELLED, TransactionStatus.CANCELLED, RiskLevel.HIGH));
        mvc.perform(post("/api/transfers/ref-1/cancel")).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("CANCELLED"));
        when(transferService.getMyActiveHolds(EMAIL)).thenReturn(List.of());
        mvc.perform(get("/api/transfers/held")).andExpect(status().isOk()).andExpect(jsonPath("$").isArray());
    }
}
