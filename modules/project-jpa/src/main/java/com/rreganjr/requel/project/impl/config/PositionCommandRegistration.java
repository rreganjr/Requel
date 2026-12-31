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
package com.rreganjr.requel.project.impl.config;

import jakarta.annotation.PostConstruct;
import org.springframework.context.annotation.Configuration;

import com.rreganjr.requel.annotation.impl.command.AnnotationCommandFactoryImpl;
import com.rreganjr.requel.project.impl.AddActorPosition;
import com.rreganjr.requel.project.impl.AddGlossaryTermPosition;
import com.rreganjr.requel.project.impl.MergeAllStepsPosition;
import com.rreganjr.requel.project.impl.MergeStepsPosition;
import com.rreganjr.requel.project.impl.SetStepActorPosition;
import com.rreganjr.requel.project.impl.AddActorToUseCasePosition;
import com.rreganjr.requel.project.impl.command.ResolveIssueWithSetStepActorPositionCommandImpl;
import com.rreganjr.requel.project.impl.command.ResolveIssueWithAddActorToUseCasePositionCommandImpl;
import com.rreganjr.requel.project.impl.command.ResolveIssueWithAddActorPositionCommandImpl;
import com.rreganjr.requel.project.impl.command.ResolveIssueWithMergeAllStepsPositionCommandImpl;
import com.rreganjr.requel.project.impl.command.ResolveIssueWithMergeStepsPositionCommandImpl;
import com.rreganjr.requel.project.impl.command.ResolveIssueWithAddGlossaryTermPositionCommandImpl;

/**
 * Central registration of position resolver commands so project-jpa entities do
 * not depend on app-layer command implementations.
 */
@Configuration
public class PositionCommandRegistration {

	@PostConstruct
	public void registerResolvers() {
		AnnotationCommandFactoryImpl.addPositionResolverCommand(AddActorPosition.class,
				ResolveIssueWithAddActorPositionCommandImpl.class);
		AnnotationCommandFactoryImpl.addPositionResolverCommand(AddGlossaryTermPosition.class,
				ResolveIssueWithAddGlossaryTermPositionCommandImpl.class);
		// #472: merge two steps of a scenario
		AnnotationCommandFactoryImpl.addPositionResolverCommand(MergeStepsPosition.class,
				ResolveIssueWithMergeStepsPositionCommandImpl.class);
		// #613: every merge a step-sequence issue offers
		AnnotationCommandFactoryImpl.addPositionResolverCommand(MergeAllStepsPosition.class,
				ResolveIssueWithMergeAllStepsPositionCommandImpl.class);
		// #468: give a step an actor role; add an actor to a use case
		AnnotationCommandFactoryImpl.addPositionResolverCommand(SetStepActorPosition.class,
				ResolveIssueWithSetStepActorPositionCommandImpl.class);
		AnnotationCommandFactoryImpl.addPositionResolverCommand(AddActorToUseCasePosition.class,
				ResolveIssueWithAddActorToUseCasePositionCommandImpl.class);
		// #515: apply a domain option's bundle and raise its follow-on questions
		AnnotationCommandFactoryImpl.addPositionResolverCommand(
				com.rreganjr.requel.project.impl.ApplyDomainOptionPosition.class,
				com.rreganjr.requel.project.impl.command.ResolveIssueWithApplyDomainOptionPositionCommandImpl.class);
		// #647: answer an open-text domain question
		AnnotationCommandFactoryImpl.addPositionResolverCommand(
				com.rreganjr.requel.project.impl.AnswerDomainQuestionPosition.class,
				com.rreganjr.requel.project.impl.command.ResolveIssueWithAnswerDomainQuestionPositionCommandImpl.class);
		// #581: give a scenario its domain's (changed) steps
		AnnotationCommandFactoryImpl.addPositionResolverCommand(
				com.rreganjr.requel.project.impl.UseDomainStepsPosition.class,
				com.rreganjr.requel.project.impl.command.ResolveIssueWithUseDomainStepsPositionCommandImpl.class);
	}
}
