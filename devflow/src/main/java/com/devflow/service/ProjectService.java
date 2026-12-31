package com.devflow.service;

import com.devflow.domain.Project;
import com.devflow.domain.ProjectMembership;
import com.devflow.domain.ProjectMembershipHistory;
import com.devflow.domain.User;
import com.devflow.dto.*;
import com.devflow.repository.ProjectMembershipHistoryRepository;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.annotation.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.validation.annotation.Validated;

import java.util.*;
import java.util.stream.Collectors;

@Service
@Validated
public class ProjectService {

    private final UserRepository userRepository;
    private final ProjectRepository projectRepository;
    private final ProjectMembershipRepository projectMembershipRepository;
    private final ProjectMembershipHistoryRepository historyRepository;

    private static final int ADMIN_PROJECT_PAGE_SIZE = 20;

    public ProjectService(UserRepository userRepository, ProjectRepository projectRepository, ProjectMembershipRepository projectMembershipRepository, ProjectMembershipHistoryRepository historyRepository) {
        this.userRepository = userRepository;
        this.projectRepository = projectRepository;
        this.projectMembershipRepository = projectMembershipRepository;
        this.historyRepository = historyRepository;
    }

    @Transactional
    public Long createProject(Long adminId, @NotNull @Valid CreateProjectForm form) {

        validateProjectDates(form);

        // admin, manager 계정 한번에 잠금 조회
        Set<Long> managerIds = new HashSet<>(form.getManagerIds());     // 실제 매니저로 지정할 사용자

        Map<Long, User> accountMap = loadAccountForUpdate(adminId, managerIds);

        User admin = getActiveAdmin(adminId, accountMap);

        // 초기 매니저 검증
        List<User> managers = getActiveManagers(managerIds, accountMap);

        Project project = new Project(
                form.getName().strip(),
                form.getDescription(),
                form.getStartDate(),
                form.getDueDate(),
                form.getJoinPolicy(),
                admin
        );
        projectRepository.save(project);

        // 초기 매니저 멤버십, 이력 저장
        saveInitialManagers(project, managers, admin);

        return project.getId();
    }

    private void saveInitialManagers(Project project, List<User> managers, User admin) {
        for (User manager : managers) {

            ProjectMembership membership = ProjectMembership.createManager(project, manager);
            projectMembershipRepository.save(membership);

            ProjectMembershipHistory history = ProjectMembershipHistory.initialManagerAssigned(membership, admin);
            historyRepository.save(history);
        }
    }

    private List<User> getActiveManagers(Set<Long> managerIds, Map<Long, User> accountMap) {

        // 모든 매니저 존재 여부 확인
        if (!accountMap.keySet().containsAll(managerIds)) {
            throw new InvalidManagerException();
        }

        List<User> managers = new ArrayList<>();

        // 계정 활성 상태 확인
        for (Long managerId : managerIds) {

            User manager = accountMap.get(managerId);

            if (manager.getAccountStatus() != User.AccountStatus.ACTIVE) {
                throw new ManagerUnavailableException();
            }
            managers.add(manager);
        }

        return managers;
    }

    private User getActiveAdmin(Long adminId, Map<Long, User> accountMap) {
        User admin = accountMap.get(adminId);

        // admin 권한 검증
        if (admin == null || admin.getAccountStatus() != User.AccountStatus.ACTIVE
            || admin.getGlobalRole() != User.GlobalRole.ADMIN) {

            throw new AccessDeniedException("프로젝트 생성 권한 없습니다.");
        }
        return admin;
    }

    private Map<Long, User> loadAccountForUpdate(Long adminId, Set<Long> managerIds) {
        Set<Long> accountIds = new HashSet<>(managerIds);
        accountIds.add(adminId);
        List<User> accounts =userRepository.findAllByIdInForUpdate(accountIds);

        return accounts.stream().collect(Collectors.toMap(User::getId, user -> user));
    }

    private void validateProjectDates(CreateProjectForm form) {
        if (form.getStartDate() != null && form.getDueDate() != null
            && form.getDueDate().isBefore(form.getStartDate())) {

            throw new IllegalArgumentException("마감일은 시작일보다 빠를 수 없습니다.");
        }
    }

    // 조회 전용 트랜잭션
    @Transactional(readOnly = true)
    public List<ManagerCandidateDto> getManagerCandidates() {
        return userRepository.findManagerCandidates(User.AccountStatus.ACTIVE);
    }

    // 어드민 - 프로젝트 목록 조회
    @Transactional(readOnly = true)
    public Page<AdminProjectListDto> getAdminProjects(String keyword, int page) {

        String normalizeKeyword = normalizedKeyword(keyword);

        // 페이지 생성
        Pageable pageable = PageRequest.of(Math.max(page, 1) - 1, ADMIN_PROJECT_PAGE_SIZE);

        // 프로젝트 기본 목록 조회
        Page<AdminProjectSummaryDto> summaries = projectRepository.findAdminProjectSummaries(normalizeKeyword, pageable);

        // 조회된 프로젝트가 없을 경우 빈 페이지 반환
        if (summaries.isEmpty()) {
            return new PageImpl<>(List.of(), summaries.getPageable(), summaries.getTotalElements());
        }

        // 프로젝트 id 별 매니저 이름, 멤버 수 조회
        List<Long> projectIds = extractProjectIds(summaries);
        Map<Long, String> managerNamesByProjectId = loadActiveManagerNames(projectIds);
        Map<Long, Long> memberCountByProjectId = loadActiveMemberCounts(projectIds);

        return summaries.map(summary -> new AdminProjectListDto(
                summary.id(),
                summary.name(),
                summary.joinPolicy(),
                summary.status(),
                summary.archivedAt(),
                managerNamesByProjectId.getOrDefault(summary.id(), ""),
                memberCountByProjectId.getOrDefault(summary.id(), 0L)
        ));

    }

    private Map<Long, Long> loadActiveMemberCounts(List<Long> projectIds) {
        List<ProjectMemberCountDto> rows = projectMembershipRepository.countActiveMembersByProjectIds(
                projectIds,
                ProjectMembership.MembershipStatus.ACTIVE,
                User.AccountStatus.ACTIVE
        );

        Map<Long, Long> result = new HashMap<>();
        for (ProjectMemberCountDto row : rows) {
            result.put(row.projectId(), row.memberCount());
        }
        return result;
    }

    private Map<Long, String> loadActiveManagerNames(List<Long> projectIds) {
        List<ProjectManagerNameDto> rows = projectMembershipRepository.findActiveManagerNames(
                projectIds,
                ProjectMembership.MembershipStatus.ACTIVE,
                ProjectMembership.ProjectRole.PROJECT_MANAGER,
                User.AccountStatus.ACTIVE
        );

        // 프로젝트 id 별로 리스트에 정리
        Map<Long, List<String>> namesByProjectId = new HashMap<>();
        for (ProjectManagerNameDto row : rows) {
            if (!namesByProjectId.containsKey(row.projectId())) {
                namesByProjectId.put(row.projectId(), new ArrayList<>());
            }
            namesByProjectId.get(row.projectId()).add(row.displayName());
        }

        HashMap<Long, String> result = new HashMap<>();
        for (Map.Entry<Long, List<String>> entry : namesByProjectId.entrySet()) {
            result.put(entry.getKey(), String.join(", ", entry.getValue()));
        }

        return result;
    }

    private List<Long> extractProjectIds(Page<AdminProjectSummaryDto> summaries) {
        List<Long> projectIds = new ArrayList<>();
        for (AdminProjectSummaryDto summary : summaries.getContent()) {
            projectIds.add(summary.id());
        }
        return projectIds;
    }

    private String normalizedKeyword(String keyword) {
        return keyword == null ? "" : keyword.strip();
    }

    public static class InvalidManagerException extends RuntimeException {
        public InvalidManagerException() {
            super("선택한 매니저 정보를 확인해 주세요.");
        }
    }

    public static class ManagerUnavailableException extends RuntimeException {
        public ManagerUnavailableException() {
            super("선택한 매니저 중 지정할 수 없는 계정이 있습니다.");
        }
    }
}
