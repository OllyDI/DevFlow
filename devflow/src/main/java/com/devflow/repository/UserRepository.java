package com.devflow.repository;

import com.devflow.domain.User;
import com.devflow.dto.ManagerCandidateDto;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    boolean existsByEmail(String email);
    Optional<User> findByEmail(String email);
    boolean existsByGlobalRole(User.GlobalRole globalRole);
    long countByGlobalRole(User.GlobalRole globalRole);

    // 비관적 쓰기 잠금 추가 - 활성 매니저가 없는 프로젝트 생성 방지
    // order by 사용 이유 - 여러 계정의 잠금 획득 순서를 통일하여 데드락 발생 가능성 줄임
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select u
            from User u
            where u.id in :ids
            order by u.id asc
            """)
    List<User> findAllByIdInForUpdate(@Param("ids") Collection<Long> ids);

    // 조회 메서드 추가
    @Query("""
            select new com.devflow.dto.ManagerCandidateDto(
                u.id,
                u.displayName,
                u.email
            )
            from User u
            where u.accountStatus = :status
            order by u.displayName asc, u.id asc
        """)
    List<ManagerCandidateDto> findManagerCandidates(@Param("status") User.AccountStatus status);

    @Query("select u.id from User u where u.email = :email")
    Optional<Long> findIdByEmail(@Param("email") String email);
}
