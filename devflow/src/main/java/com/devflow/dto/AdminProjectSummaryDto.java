package com.devflow.dto;

import com.devflow.domain.Project;

import java.time.Instant;

public record AdminProjectSummaryDto(Long id,
                                     String name,
                                     Project.JoinPolicy joinPolicy,
                                     Project.ProjectStatus status,
                                     Instant archivedAt) {
}
