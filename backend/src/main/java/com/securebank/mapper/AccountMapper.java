package com.securebank.mapper;

import com.securebank.dto.account.AccountDto;
import com.securebank.dto.admin.AdminAccountDto;
import com.securebank.entity.Account;
import com.securebank.util.MaskingUtils;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(imports = MaskingUtils.class)
public interface AccountMapper {

    @Mapping(target = "maskedAccountNumber", expression = "java(MaskingUtils.maskAccountNumber(account.getAccountNumber()))")
    AccountDto toDto(Account account);

    @Mapping(target = "ownerName", source = "owner.fullName")
    @Mapping(target = "ownerEmail", source = "owner.email")
    AdminAccountDto toAdminDto(Account account);
}
