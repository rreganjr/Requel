/*
 * This file is part of Requel - the Collaborative Requirements
 * Elicitation System.
 *
 * Copyright 2026 Ron Regan Jr. All Rights Reserved.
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
package com.rreganjr.requel.service.config;

import com.rreganjr.platform.command.AuthorizationException;
import com.rreganjr.requel.gateway.ProjectContentTooLargeException;
import com.rreganjr.requel.service.api.dto.ErrorResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

/**
 * Global exception handler for the API layer. Maps domain exceptions
 * to appropriate HTTP status codes and error response bodies.
 */
@RestControllerAdvice(basePackages = "com.rreganjr.requel.service")
public class ApiExceptionHandler {

    @ExceptionHandler(AuthorizationException.class)
    public ResponseEntity<ErrorResponse> handleAuthorization(AuthorizationException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ErrorResponse.of("FORBIDDEN", e.getMessage()));
    }

    /**
     * #274: a project content read over the character cap. 422 with the message, which names the
     * overflow; {@code RestQueryGateway} rebuilds the exception from it.
     */
    @ExceptionHandler(ProjectContentTooLargeException.class)
    public ResponseEntity<ErrorResponse> handleContentTooLarge(ProjectContentTooLargeException e) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(ErrorResponse.of(ProjectContentTooLargeException.CODE, e.getMessage()));
    }

    /** #275: a report generator that could not produce its document. 422 with the cause. */
    @ExceptionHandler(com.rreganjr.requel.project.exception.ReportGenerationException.class)
    public ResponseEntity<ErrorResponse> handleReportFailed(
            com.rreganjr.requel.project.exception.ReportGenerationException e) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(ErrorResponse.of(
                        com.rreganjr.requel.project.exception.ReportGenerationException.CODE,
                        e.getMessage()));
    }

    /** #496: the report-run read named a generator the project doesn't have. 404 naming those it has. */
    @ExceptionHandler(com.rreganjr.requel.service.query.ProjectQueryController.NoSuchReportGeneratorException.class)
    public ResponseEntity<ErrorResponse> handleNoSuchReportGenerator(
            com.rreganjr.requel.service.query.ProjectQueryController.NoSuchReportGeneratorException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.of("NOT_FOUND", e.getMessage()));
    }

    /** #649: an upload over spring.servlet.multipart.max-file-size. */
    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> handleUploadTooLarge(MaxUploadSizeExceededException e) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(ErrorResponse.of("TOO_LARGE",
                "The file is larger than this server accepts"
                        + " (spring.servlet.multipart.max-file-size)."));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleBadRequest(IllegalArgumentException e) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of("BAD_REQUEST", e.getMessage()));
    }
}
