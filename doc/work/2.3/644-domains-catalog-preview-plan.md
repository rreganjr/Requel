# #644 Domains catalog, shared preview, and project domain updates implementation plan

https://github.com/rreganjr/Requel/issues/644

Target release **2.3**. Base implementation on `release/2.3`. Part 1 of 4 of the Domains epic [#637](https://github.com/rreganjr/Requel/issues/637). The overall design is in [637-domains-redesign-plan.md](637-domains-redesign-plan.md). This plan carries the parts this ticket delivers.

## Summary

Make domains easier to browse, apply, and update. Preview what a domain brings to a project before adding it, from the catalog, the new-project wizard, and Project tools.

The approved mockups are attached to #637 and available locally in `tmp/domains-ux/`.

| View | Mockup |
| --- | --- |
| Searchable domain catalog | `01-domain-catalog.png` |
| Starter items in an existing-project preview | `02-domain-starter-preview.png` |
| Question and answer effects in the new-project wizard | `03-domain-question-preview.png` |
| Applied domains and available updates | `04-project-domains.png` |
| Review before applying a newer version | `05-review-domain-update.png` |

## Scope

- Keep `/domains` and `/domains/:key` and the existing signed-in catalog access. Use the shared filter patterns from #632. Show descriptions, versions, starter item counts, and initial question counts. Add summary fields derived from the same base-set and top-level-question logic as the detail API. Keep the existing total counts for API callers. Keep the administrator's existing visibility controls and hidden-domain filtering.
- Reuse the preview across the catalog and the two project flows. Show **Included at setup** by entity type and **Questions after setup** with expandable answers, their item bundles, and follow-up questions. Previewing an answer expands its effects. The choice that applies the answer is made later in **Open Issues**.
- Coordinate with #619. **Use this domain** selects it in the new-project draft, and **Create project with domain** applies it at the existing commit point. Keep the selected domain while navigating Back. Show the domain and version under review and ask the user to review again if the available version changes before creation or apply.
- Coordinate with #615. Open **Project Domains** from Project tools and show applied versions, available updates, entries available to add, and applied domains that are missing from the server. Preview the selected definition before **Add to project**. Keep the existing `AddDomain` command and permissions. Bind confirmation to the reviewed version in the server command, with compatibility for callers that omit an expected version.
- **Review update** shows the applied and available versions and describes the existing matching and gap-filling behavior. Explain that the update can raise new questions and report differing scenario steps through Open Issues. On add or update, show the actual new and matched item counts and initial questions raised, link to Open Issues, and refresh the project summaries. Use in-flight feedback and keep failures in context so users can retry safely.

## Verification

- Extend the existing domain API, loader, XML format, and browser coverage, including `DomainApiIT`, `DomainLoaderIT`, `AddDomainIT`, and `DomainOptionApplyIT`. Check catalog counts, empty and hidden domains, both preview entry points, versions unavailable on the current server, and preview/apply version conflicts. Verify base items, matching, counts, and links to questions after adding or updating.
- Check keyboard navigation and focus in the preview, editor, publish review, and Open Issues review. Check readable narrow layouts and clear loading, success, and error states.

## Locked decisions

### At review (Ron), December 21, 2026

1. **One preview, used in three places:** the catalog, **Start with a domain** in the new-project wizard, and **Add a domain** in Project tools. It replaces the plain domain picker #619 keeps.
2. **The preview shows Included at setup by item type and Questions after setup,** with each answer expandable to its items and follow-up questions. Expanding an answer applies nothing; answers are chosen later in Open Issues.
3. **Add and update are bound to the version the user reviewed.** `AddDomain` takes an optional expected version. If the available version has changed, the server refuses and the user reviews again. A caller that omits it behaves as today.
4. **Project Domains is its own page, opened from Project tools:** applied versions, available updates, domains available to add, and applied domains missing from the server.
5. **After an add or update, the result shows what happened:** new items, matched items, and questions raised, with a link to Open Issues.
6. **Catalog counts are additive fields on the catalog read.** Server and frontend; no migration.

## Out of scope

- Authoring and publishing domains (#646).
- Model elements, relationships, and stakeholders as bundle items (#645).
- Open-text questions (#647).
- How a domain update matches existing items and fills gaps. This ticket explains the existing behavior; it does not change it.

## Risks

- **The preview is built once and used by two later tickets** (#646 for drafts, #647 for open-text questions). Keep it driven by the domain detail read, with no assumptions about item types.
- **Counts in the catalog must match the preview.** Both come from the same base-set and top-level-question logic on the server.
- **A version changing between preview and apply** is rare with file-loaded domains and common once #646 lets administrators publish. Decision 3 is there for that.

## AC mapping

| Acceptance criterion | Check |
|---|---|
| The catalog shows descriptions, versions, starter item counts, and initial question counts; the same preview is available from the catalog, the wizard, and Project tools; it shows what is included at setup and what each answer can add | `DomainApiIT` for counts; preview specs from the three entry points; empty and hidden domains |
| Project Domains shows the applied version and updates; review before applying; the result shows added and matched items and links to questions; access and update rules apply | `AddDomainIT`; Project Domains specs; versions unavailable on the server |
| Confirmation is bound to the reviewed version; an omitted expected version behaves as today | Preview and apply version-conflict tests |
| Catalog links, XML and CLI loading, question resolution, and updates keep working; keyboard and narrow layouts | `DomainLoaderIT`, `DomainOptionApplyIT`; `domains-514` and `domains-516` e2e; keyboard and narrow checks |

## Dependencies, gates and open decisions

Added in the 2.3 cross-plan review on December 21, 2026, when #637 was split.

- **Lands after:** #615 (Project tools), #619 (wizard starting point), #632 (filter patterns), and #643.
- **Hands off to:** #646 reuses the preview for drafts.
- **Touches:** Backend and frontend. Summary fields on the catalog read and the expected version on `AddDomain` change `modules/**`, so the gate includes `mvn clean verify`. No migration.
- **Existing Playwright coverage to update in the same PR:** `domains-514`, `domains-516`.
- **Still to write before coding:** nothing.
