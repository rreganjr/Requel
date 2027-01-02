/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2025 Ron Regan Jr. All Rights Reserved.
 *
 * Requel is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Requel is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Requel. If not, see <http://www.gnu.org/licenses/>.
 *
 */
package com.rreganjr.repository.jpa;

import jakarta.persistence.EntityExistsException;
import jakarta.persistence.OptimisticLockException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Path;
import org.hibernate.StaleObjectStateException;
import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.LockAcquisitionException;
import org.hibernate.exception.LockTimeoutException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import com.rreganjr.platform.exception.EntityException;
import com.rreganjr.platform.exception.EntityExceptionActionType;
import com.rreganjr.platform.exception.EntityLockException;
import com.rreganjr.platform.exception.StaleVersionException;

import java.sql.SQLException;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/**
 * Unit tests for {@link ExceptionMapper}.
 *
 * Uses the real {@link ExceptionMapper} constructed with its default adapter set.
 * No Spring context required.
 *
 * Key behaviour under test:
 * - EntityException passthrough (already domain exception)
 * - Unmapped RuntimeException passthrough
 * - Unmapped checked Exception wrapped in EntityException
 * - Lock failures (JPA, Hibernate, Spring) → EntityLockException, never a StaleVersionException (#659)
 * - A foreign-key failure keeps the database's exception, whatever entity it is about (#659)
 * - EntityExistsException → EntityException (uniqueness conflict)
 * - jakarta.validation.ConstraintViolationException → BeanValidationException
 * - Nested cause chain: adapter found for a cause, not the top-level exception
 */
class ExceptionMapperTest {

    private ExceptionMapper mapper;

    @BeforeEach
    void setUp() {
        mapper = new ExceptionMapper();
    }

    // -------------------------------------------------------------------------
    // Passthrough cases
    // -------------------------------------------------------------------------

    @Test
    void entityExceptionReturnedAsIs() {
        EntityException original = EntityException.uniquenessConflict(null, null, null, null);

        RuntimeException result = mapper.convertException(original);

        assertThat(result).isSameAs(original);
    }

    @Test
    void unmappedRuntimeExceptionReturnedAsIs() {
        IllegalArgumentException original = new IllegalArgumentException("bad arg");

        RuntimeException result = mapper.convertException(original);

        assertThat(result).isSameAs(original);
    }

    @Test
    void unmappedCheckedExceptionWrappedInEntityException() {
        Exception checked = new Exception("some checked exception");

        RuntimeException result = mapper.convertException(checked);

        assertThat(result).isInstanceOf(EntityException.class);
    }

    // -------------------------------------------------------------------------
    // Optimistic-lock family → EntityLockException
    // -------------------------------------------------------------------------

    @Test
    void jpaOptimisticLockExceptionMapsToEntityLockException() {
        OptimisticLockException ex = new OptimisticLockException("stale");

        RuntimeException result = mapper.convertException(ex);

        assertThat(result).isInstanceOf(EntityLockException.class);
    }

    @Test
    void hibernateStaleObjectStateExceptionMapsToEntityLockException() {
        StaleObjectStateException ex = new StaleObjectStateException("SomeEntity", 42L);

        RuntimeException result = mapper.convertException(ex);

        assertThat(result).isInstanceOf(EntityLockException.class);
    }

    @Test
    void springCannotAcquireLockExceptionMapsToEntityLockException() {
        CannotAcquireLockException ex = new CannotAcquireLockException("lock timeout");

        RuntimeException result = mapper.convertException(ex);

        assertThat(result).isInstanceOf(EntityLockException.class);
    }

    @Test
    void springObjectOptimisticLockingFailureMapsToEntityLockException() {
        ObjectOptimisticLockingFailureException ex =
                new ObjectOptimisticLockingFailureException("SomeEntity", 1L);

        RuntimeException result = mapper.convertException(ex);

        assertThat(result).isInstanceOf(EntityLockException.class);
    }

    /**
     * #659: a race with another transaction is retried and a stale version is not, so the mapper must
     * not turn one into the other. A deadlock used to come out as "The Unknown Type is out of date."
     */
    @ParameterizedTest(name = "{0}")
    @MethodSource("lockFailures")
    void aLockFailureIsNotAStaleVersion(String kind, RuntimeException failure) {
        RuntimeException result = mapper.convertException(failure);

        assertThat(result).isInstanceOf(EntityLockException.class)
                .isNotInstanceOf(StaleVersionException.class)
                .hasMessage("This item is being updated. Try again in a moment.")
                .hasCause(failure);
    }

    static Stream<Arguments> lockFailures() {
        SQLException deadlock = new SQLException("Deadlock found", "40001", 1213);
        SQLException lockWait = new SQLException("Lock wait timeout exceeded", "41000", 1205);
        return Stream.of(
                Arguments.of("deadlock", new LockAcquisitionException("deadlock", deadlock)),
                Arguments.of("Spring deadlock", new CannotAcquireLockException("deadlock", deadlock)),
                Arguments.of("lock wait", new LockTimeoutException("lock wait", lockWait, "update goals")),
                Arguments.of("Spring lock wait", new PessimisticLockingFailureException("lock wait", lockWait)),
                Arguments.of("JPA version", new OptimisticLockException("changed")),
                Arguments.of("Hibernate version", new StaleObjectStateException("Goal", 42L)),
                Arguments.of("Spring version", new ObjectOptimisticLockingFailureException("Goal", 42L)));
    }

    /** #659: the retry recognizes a foreign-key failure by the database's exception. */
    @Test
    void aForeignKeyFailureKeepsTheDatabasesException() {
        SQLException sql = new SQLException("a foreign key constraint fails", "23000", 1451);
        ConstraintViolationException ex = new ConstraintViolationException("delete", sql, "FK_x");

        RuntimeException result = mapper.convertException(ex);

        assertThat(result).isInstanceOf(EntityException.class).hasCause(sql)
                .hasMessage("a foreign key constraint fails");
        assertThat(new ConstraintViolationExceptionAdapter("name").convert(ex, String.class, "an entity",
                EntityExceptionActionType.Creating)).hasCause(sql);
    }

    // -------------------------------------------------------------------------
    // EntityExistsException → EntityException (uniqueness)
    // -------------------------------------------------------------------------

    @Test
    void entityExistsExceptionMapsToEntityException() {
        EntityExistsException ex = new EntityExistsException("duplicate");

        RuntimeException result = mapper.convertException(ex);

        assertThat(result).isInstanceOf(EntityException.class);
    }

    // -------------------------------------------------------------------------
    // jakarta.validation.ConstraintViolationException → BeanValidationException
    // -------------------------------------------------------------------------

    @Test
    void beanValidationConstraintViolationMapsToBeanValidationException() {
        ConstraintViolation<?> violation = mock(ConstraintViolation.class);
        Path path = mock(Path.class);
        when(path.toString()).thenReturn("username");
        when(violation.getPropertyPath()).thenReturn(path);
        when(violation.getMessage()).thenReturn("must not be blank");

        jakarta.validation.ConstraintViolationException ex =
                new jakarta.validation.ConstraintViolationException(Set.of(violation));

        RuntimeException result = mapper.convertException(ex);

        assertThat(result).isInstanceOf(BeanValidationException.class);
        BeanValidationException bve = (BeanValidationException) result;
        assertThat(bve.getEntityPropertyNames()).containsExactly("username");
        assertThat(bve.getFieldMessages()).containsExactly("must not be blank");
    }

    // -------------------------------------------------------------------------
    // Cause chain: adapter found for a nested cause, not the wrapper
    // -------------------------------------------------------------------------

    @Test
    void nestedOptimisticLockCauseMapsToEntityLockException() {
        // ExceptionMapper unwinds the cause stack: most specific (deepest) first.
        // The top-level wrapper has no adapter; the nested cause does.
        OptimisticLockException cause = new OptimisticLockException("stale");
        RuntimeException wrapper = new RuntimeException("transaction failed", cause);

        RuntimeException result = mapper.convertException(wrapper);

        assertThat(result).isInstanceOf(EntityLockException.class);
    }
}
