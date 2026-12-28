package com.devflow.repository;

import com.devflow.domain.Project;
import com.devflow.dto.AdminProjectSummaryDto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    // 관리자 프로젝트 목록 검색 필터
    String ADMIN_PROJECT_FILTER = """
            from Project p
            where :keyword = ''
                or locate(lower(:keyword), lower(p.name)) > 0
                or locate(
                    lower(:keyword),
                    concat(
                        'df-',
                        case
                            when p.id < 10 then '00'
                            when p.id < 100 then '0'
                            else ''
                        end,
                        cast(p.id as String)
                    )
                ) > 0
            """;

    // 관리자 프로젝트 목록 조회
    @Query(value = """
                    select new com.devflow.dto.AdminProjectSummaryDto(
                        p.id, p.name, p.joinPolicy, p.status, p.archivedAt
                    )
                    """ + ADMIN_PROJECT_FILTER + " order by p.id desc",

            countQuery = "select count(p) " + ADMIN_PROJECT_FILTER
    )
    Page<AdminProjectSummaryDto> findAdminProjectSummaries(@Param("keyword") String keyword, Pageable pageable);
}
