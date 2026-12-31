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
package com.rreganjr.requel.project.impl.domain;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;

import org.hibernate.Hibernate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.w3c.dom.Element;
import org.w3c.dom.Node;

import com.rreganjr.repository.jpa.EntityProxyInterceptor;
import com.rreganjr.requel.domain.format.DomainContent;
import com.rreganjr.requel.domain.format.DomainDocument;
import com.rreganjr.requel.project.Domain;
import com.rreganjr.requel.project.DomainBundleMember;
import com.rreganjr.requel.project.DomainOption;
import com.rreganjr.requel.project.DomainQuestion;
import com.rreganjr.requel.project.ModelRelationship;
import com.rreganjr.requel.project.ProjectOrDomainEntity;
import com.rreganjr.requel.project.Scenario;
import com.rreganjr.requel.project.SolutionElement;
import com.rreganjr.requel.project.Step;
import com.rreganjr.requel.project.impl.command.ExportProjectCommandImpl;
import com.rreganjr.requel.tagging.TagExportAssignment;
import com.rreganjr.requel.tagging.TagExportProvider;
import com.rreganjr.requel.utils.jaxb.JaxbAdapterConfigurer;

import jakarta.xml.bind.JAXBContext;
import jakarta.xml.bind.JAXBException;
import jakarta.xml.bind.Marshaller;

/**
 * #646: a loaded domain as a domain file, for its draft to start from. Its entities are written as a
 * project's export writes them, so nothing they hold is left out, less what a domain's don't have.
 *
 * <p>
 * An entity's id in the file isn't kept when it loads, so it gets one from its name: the same each
 * time, so that a draft started from one version can still be compared with another.
 */
@Component
public class DomainExporter {

	/** What an export says of a project's entity that a domain's loader ignores. */
	private static final List<String> DROPPED_ATTRIBUTES = List.of("createdBy", "dateCreated", "key", "reviewStatus",
			"approvedBy", "approvedAt", "approvalFingerprint");

	private static final int ID_WORDS_MAX = 60;

	private final JaxbAdapterConfigurer adapters;
	private final TagExportProvider tags;

	public DomainExporter(JaxbAdapterConfigurer adapters, TagExportProvider tags) {
		this.adapters = adapters;
		this.tags = tags;
	}

	/** Building it takes seconds. */
	private static final class Context {
		static final JAXBContext JAXB;
		static {
			try {
				JAXB = JAXBContext.newInstance(ExportProjectCommandImpl.CLASSES_FOR_JAXB);
			} catch (JAXBException e) {
				throw new ExceptionInInitializerError(e);
			}
		}
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public DomainDocument export(Domain domain) {
		List<ProjectOrDomainEntity> entities = entities(domain);
		Map<String, String> ids = new LinkedHashMap<>();
		Map<DomainBundleMember, String> members = new HashMap<>();
		Set<String> taken = new HashSet<>();
		for (DomainQuestion question : domain.getQuestions()) {
			taken.add(question.getQuestionRef());
			question.getOptions().forEach(option -> taken.add(option.getOptionRef()));
		}
		for (ProjectOrDomainEntity entity : entities) {
			String id = unique(idWords(entity), taken);
			ids.put(entity.getXmlId(), id);
			DomainBundleMember.DomainEntityType.of(entity)
					.ifPresent(type -> members.put(new DomainBundleMember(type, entity.getId()), id));
		}

		DomainDocument document = DomainDocument.create(domain.getKey(), domain.getDomainVersion(), domain.getName());
		for (ProjectOrDomainEntity entity : entities) {
			if (entity instanceof SolutionElement element && element.getParent() != null) {
				continue; // written inside its parent
			}
			Element element = marshal(entity);
			clean(element, ids);
			document.add(element);
		}
		for (TagExportAssignment tag : tags.exportAssignmentsFor(EntityProxyInterceptor.unwrap(domain))) {
			if (tag.entity() instanceof ProjectOrDomainEntity entity && ids.containsKey(entity.getXmlId())) {
				document.addTag(tag.entityType(), ids.get(entity.getXmlId()), tag.token());
			}
		}
		document.apply(new DomainContent(domain.getName(), domain.getText(), document.content().items(),
				questions(domain.getTopLevelQuestions(), members, taken)));
		return document;
	}

	/** Every entity, and the steps with the first scenario that has them, in the order they were loaded. */
	private static List<ProjectOrDomainEntity> entities(Domain domain) {
		List<ProjectOrDomainEntity> entities = new ArrayList<>();
		addAll(entities, domain.getGlossaryTerms());
		addAll(entities, domain.getGoals());
		addAll(entities, domain.getActors());
		addAll(entities, domain.getStories());
		Set<Long> steps = new HashSet<>();
		List<ProjectOrDomainEntity> scenarios = new ArrayList<>();
		addAll(scenarios, domain.getScenarios());
		for (ProjectOrDomainEntity scenario : scenarios) {
			for (Step step : ((Scenario) scenario).getSteps()) {
				ProjectOrDomainEntity real = real(step);
				if (!(real instanceof Scenario) && steps.add(real.getId())) {
					entities.add(real);
				}
			}
			entities.add(scenario);
		}
		addAll(entities, domain.getUseCases());
		addAll(entities, domain.getStakeholders());
		addAll(entities, domain.getSolutionElements());
		addAll(entities, domain.getModelRelationships());
		return entities;
	}

	private static void addAll(List<ProjectOrDomainEntity> to, Collection<? extends ProjectOrDomainEntity> from) {
		from.stream().map(DomainExporter::real).sorted(Comparator.comparing(ProjectOrDomainEntity::getId)).forEach(to::add);
	}

	private static ProjectOrDomainEntity real(ProjectOrDomainEntity entity) {
		return (ProjectOrDomainEntity) Hibernate.unproxy(EntityProxyInterceptor.unwrap(entity));
	}

	private Element marshal(ProjectOrDomainEntity entity) {
		try {
			DocumentBuilderFactory factory = DocumentBuilderFactory.newDefaultInstance();
			factory.setNamespaceAware(true);
			org.w3c.dom.Document holder = factory.newDocumentBuilder().newDocument();
			Marshaller marshaller = Context.JAXB.createMarshaller();
			// an entity on its own names others that aren't there, which JAXB would refuse
			marshaller.setEventHandler(event -> true);
			adapters.configure(marshaller);
			marshaller.marshal(entity, holder);
			return holder.getDocumentElement();
		} catch (JAXBException | ParserConfigurationException e) {
			throw new IllegalStateException("The domain's " + entity.getXmlId() + " can't be written", e);
		}
	}

	private static void clean(Element element, Map<String, String> ids) {
		DROPPED_ATTRIBUTES.forEach(element::removeAttribute);
		boolean relation = "goalRelation".equals(element.getLocalName());
		if (relation) {
			element.removeAttribute("id"); // nothing names it
		} else if (element.hasAttribute("revision")) {
			element.setAttribute("revision", "1");
		}
		for (String name : List.of("id", "from", "to", "toGoal", "canonicalTerm")) {
			String id = ids.get(element.getAttribute(name));
			if (id != null) {
				element.setAttribute(name, id);
			}
		}
		if ("false".equals(element.getAttribute("external"))) {
			element.removeAttribute("external");
		}
		if (element.getLocalName().endsWith("Ref")) {
			String id = ids.get(element.getTextContent().trim());
			if (id != null) {
				element.setTextContent(id);
			}
			return;
		}
		Node next;
		for (Node node = element.getFirstChild(); node != null; node = next) {
			next = node.getNextSibling();
			if (node instanceof Element child) {
				if ("annotations".equals(child.getLocalName())) {
					element.removeChild(child);
				} else {
					clean(child, ids);
					if (!child.hasAttributes() && !child.hasChildNodes()) {
						element.removeChild(child); // JAXB writes an empty list's holder
					}
				}
			}
		}
	}

	private static List<DomainContent.Question> questions(List<DomainQuestion> questions,
			Map<DomainBundleMember, String> members, Set<String> taken) {
		List<DomainContent.Question> content = new ArrayList<>();
		for (DomainQuestion question : questions) {
			String id = question.getQuestionRef() != null ? question.getQuestionRef()
					: unique("question-" + words(question.getText()), taken);
			List<DomainContent.Option> options = new ArrayList<>();
			List<DomainOption> inOrder = new ArrayList<>(question.getOptions());
			inOrder.sort(Comparator.comparingInt(DomainOption::getOrdinal));
			for (DomainOption option : inOrder) {
				String ref = option.getOptionRef();
				List<DomainQuestion> raised = new ArrayList<>(option.getRaisedQuestions());
				raised.sort(Comparator.comparingInt(DomainQuestion::getOrdinal));
				options.add(new DomainContent.Option(ref == null || ref.contains("/") ? null : ref, ref, option.getText(),
						option.getBundle().stream().sorted(Comparator.comparing(DomainBundleMember::entityType)
								.thenComparing(DomainBundleMember::entityId)).map(members::get)
								.filter(java.util.Objects::nonNull).toList(),
						questions(raised, members, taken)));
			}
			content.add(new DomainContent.Question(id, question.getText(), question.getSeverity().name(), options,
					!question.isOpenText() ? null : new DomainContent.OpenText(
							question.getAnswerField() == null ? null : question.getAnswerField().name())));
		}
		return content;
	}

	private static String idWords(ProjectOrDomainEntity entity) {
		if (entity instanceof SolutionElement element) {
			StringBuilder path = new StringBuilder(words(element.getName()));
			for (SolutionElement up = element.getParent(); up != null; up = up.getParent()) {
				path.insert(0, words(up.getName()) + "-");
			}
			return "element-" + path;
		}
		if (entity instanceof ModelRelationship relationship) {
			return "relationship-" + words(relationship.getFrom().getName()) + "-to-" + words(relationship.getTo().getName());
		}
		String type = DomainBundleMember.DomainEntityType.of(entity)
				.map(t -> t.name().toLowerCase(Locale.ROOT).replace('_', '-')).orElse("step");
		return type + "-" + words(entity.getName());
	}

	private static String words(String text) {
		String plain = Normalizer.normalize(text == null ? "" : text, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
				.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
		return plain.length() <= ID_WORDS_MAX ? plain : plain.substring(0, ID_WORDS_MAX).replaceAll("-$", "");
	}

	private static String unique(String id, Set<String> taken) {
		String unique = id;
		for (int n = 2; !taken.add(unique); n++) {
			unique = id + "-" + n;
		}
		return unique;
	}
}
