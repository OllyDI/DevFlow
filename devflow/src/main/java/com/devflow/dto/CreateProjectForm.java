package com.devflow.dto;

import com.devflow.domain.Project;
import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;
import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
public class CreateProjectForm {

    @NotBlank(message = "프로젝트 이름을 입력해 주세요.")
    @Size(max = 100, message = "프로젝트 이름은 100자 이하여야 합니다.")
    private String name;
    private String description;

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate startDate;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate dueDate;

    @NotNull(message = "프로젝트 참여 방식을 선택해 주세요.")
    private Project.JoinPolicy joinPolicy;

    @NotEmpty(message = "프로젝트 매니저를 한 명 이상 지정해 주세요.")
    private List<@NotNull @Positive Long> managerIds = new ArrayList<>();
}
