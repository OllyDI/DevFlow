package com.devflow.dto;

import com.devflow.domain.Project;

import java.time.Instant;
import java.util.Locale;

public record AdminProjectListDto(Long id,
                                  String name,
                                  Project.JoinPolicy joinPolicy,
                                  Project.ProjectStatus status,
                                  Instant archivedAt,
                                  String managerNames,
                                  long memberCount) {

    public String projectCode() {
        return String.format(Locale.ROOT, "DF-%03d", id);
    }

    public String joinPolicyName() {
        return switch (joinPolicy) {
            case INVITE_ONLY -> "초대 전용";
            case APPLICATION_AND_INVITE -> "참여 신청과 초대";
        };
    }

    public String statusLabel() {
        if (archivedAt != null) {
            return "보관됨";
        }

        return switch (status) {
            case ACTIVE -> "진행 중";
            case COMPLETED -> "완료";
        };
    }
}
