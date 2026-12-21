package com.securebank.mapper;

import com.securebank.dto.payee.PayeeDto;
import com.securebank.entity.Payee;
import com.securebank.util.MaskingUtils;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(imports = MaskingUtils.class)
public interface PayeeMapper {

    /**
     * @param newPayee whether Scam Shield still treats this payee as new
     * @param flagged  whether the payee's account has an open scam flag
     */
    @Mapping(target = "id", source = "payee.id")
    @Mapping(target = "accountNumber", source = "payee.payeeAccountNumber")
    @Mapping(target = "nickname", source = "payee.nickname")
    @Mapping(target = "addedAt", source = "payee.addedAt")
    @Mapping(target = "firstTransferAt", source = "payee.firstTransferAt")
    @Mapping(target = "maskedAccountNumber", expression = "java(MaskingUtils.maskAccountNumber(payee.getPayeeAccountNumber()))")
    @Mapping(target = "maskedName", expression = "java(MaskingUtils.maskName(payee.getVerifiedName()))")
    @Mapping(target = "newPayee", source = "newPayee")
    @Mapping(target = "flagged", source = "flagged")
    PayeeDto toDto(Payee payee, boolean newPayee, boolean flagged);
}
