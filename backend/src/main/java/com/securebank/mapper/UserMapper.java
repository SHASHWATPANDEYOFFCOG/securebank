package com.securebank.mapper;

import com.securebank.dto.auth.UserDto;
import com.securebank.entity.User;
import org.mapstruct.Mapper;

@Mapper
public interface UserMapper {

    UserDto toDto(User user);
}
