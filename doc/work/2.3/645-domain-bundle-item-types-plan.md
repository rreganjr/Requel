# #645 Domain bundles for model elements, relationships, and stakeholders without accounts implementation plan

https://github.com/rreganjr/Requel/issues/645

Target release **2.3**. Base implementation on `release/2.3`. Part 2 of 4 of the Domains epic [#637](https://github.com/rreganjr/Requel/issues/637). The overall design is in [637-domains-redesign-plan.md](637-domains-redesign-plan.md). This plan carries the parts this ticket delivers.

## Summary

Let a domain's starter set and answer bundles carry solution model elements, their relationships, and stakeholders without accounts, so a domain can seed the solution side of a project and the people it concerns.

## Scope

- Reuse the existing goal, actor, story, use case, scenario, and glossary item shapes. An actor item carries the Person or System kind that #611 adds to the domain format. A scenario carries its steps. Extend the domain format, read models, and bundle copier for solution model elements and their relationships and for stakeholders without accounts. Use normal project creation and matching rules and ensure each relationship has eligible endpoints when its bundle is applied. A stakeholder added from a domain is a project record without an account assignment. Check the applicable type and issue permissions before changing the project.
- Reuse `ApplyDomainOptionPosition` and the existing resolution command for fixed choices. Apply the chosen bundle and follow-up questions in the project through the existing transaction and provenance mechanisms. Preserve existing handling of related items and scenario differences when items match.

## Verification

- Exercise both fixed question types, shared bundle items, nested follow-ups, scenario dependencies, model relationships, and stakeholders without accounts. Exercise user permissions and confirm a refused bundle leaves the project consistent.

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026, when #637 was split.

- **Lands after:** #611 (actor kind in the domain format) and #631 (labels for stakeholders without accounts).
- **Hands off to:** #646 authors these item types. #647 maps an answer to a stakeholder without an account.
- **Touches:** Backend only: `domain-format` (`domain.xsd`, `DomainFileChecker`), the loader, the read models, and the bundle copier, plus `doc/guides/DOMAINS.md`. The gate is `mvn clean verify`. No migration expected, since a published domain is stored as its file; confirm at ticket review.
- **Existing Playwright coverage to update in the same PR:** None. Extend `DomainLoaderIT`, `AddDomainIT`, and `DomainOptionApplyIT`.
- **Still to write before coding:** the locked decisions, out-of-scope list, risks, and a mapping from each acceptance criterion to its check, as the 2.2 plans have.
