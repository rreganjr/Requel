# #563 — Import requirements from .docx and PDF

https://github.com/rreganjr/Requel/issues/563

Branch `563-docx-pdf-import` from `release/2.2` (after #511 merges), PR to `release/2.2`. Size 5.

## Summary

#503 imports requirements from text and Markdown. This adds Word (`.docx`) and PDF. A reader turns
the file into Markdown text; from then on the import is #503's, unchanged: the session stores the
text, the AI extracts candidates, the user reviews and applies them. `.docx` keeps its headings,
lists and tables as Markdown. PDF keeps its reading order and drops the lines repeated on every
page. A scanned PDF, an encrypted file or a zip bomb is refused with a message naming the problem.
The CLI and MCP agents send these files base64-encoded in the start command.

## Review decisions (2026-12-05)

- **CLI and MCP upload:** a new `contentBase64` field on `StartDocumentImportInput`, one path for
  both. The UI keeps its multipart upload.
- **`.doc` (Word 97-2003):** not accepted. It is refused with a message to save it as `.docx`.
- **Placement:** a `DocumentTextReader` interface and the two readers in service-impl's
  `docimport` package, next to the code that calls them. No new module.

## What the tree has (from #503 and #511)

- `DocumentImportCommandRegistrar.upload(MultipartFile)` checks the size limit
  (`requel.import.max-upload-bytes`, 10 MB), picks the media type from the content type and name
  (`DocumentImportService.mediaTypeOf`), refuses anything but `text/plain` and `text/markdown`, and
  decodes the bytes as UTF-8.
- `DocumentImportService.start` checks the media type against `MEDIA_TYPES`, the text against
  `maxTextChars`, and stores text, media type and file name on the session.
- `ImportAvailabilityDto.mediaTypes` tells the UI what it may upload; the file input's `accept` is
  hard-coded to `.md,.markdown,.txt`.
- The CLI reads `.md`/`.txt` files as UTF-8 and sends `text` in the JSON command.
- Neither POI nor PDFBox is a dependency today.

## Locked decisions

### Readers

- `DocumentTextReader` (service-impl, `docimport`): `boolean reads(String mediaType)` and
  `String read(byte[] bytes, String fileName)`, returning Markdown, throwing
  `IllegalArgumentException` with a user-facing message for a file it refuses.
- `DocumentReaders`: picks the reader by media type. The plain text and Markdown reader is the
  existing UTF-8 decode with the byte-order mark dropped, moved out of the registrar.
- **`DocxTextReader`** (Apache POI `poi-ooxml`, `XWPFDocument`):
  - paragraphs styled `Heading1`..`Heading6` (or `Title`) become `#`..`######`;
  - numbered and bulleted paragraphs become `1.` and `-` items, indented by list level;
  - tables become Markdown tables (first row as the header, `|` escaped, cell text joined);
  - other paragraphs become paragraphs. Headers, footers, comments and tracked deletions are
    skipped; images are dropped.
  - Zip limits set once: `ZipSecureFile.setMinInflateRatio(0.01)` (POI's default, made explicit),
    `setMaxEntrySize` 100 MB, `setMaxTextSize` from `maxTextChars`. A bomb is refused as "not a
    valid Word document, or too large when unpacked".
  - An encrypted (password-protected) `.docx` and a `.doc` are refused with their own messages.
- **`PdfTextReader`** (Apache PDFBox 3, `Loader.loadPDF` with `MemoryUsageSetting` mixed, so a
  large PDF spills to a temporary file rather than the heap):
  - `PDFTextStripper` with `setSortByPosition(true)`, page by page;
  - a line that appears (trimmed, digits normalised) at the top or bottom of at least half the
    pages, and on at least 3, is a header, footer or page number and is dropped;
  - pages are joined with a blank line; no Markdown headings are invented;
  - fewer than 20 non-space characters per page on average means no text layer: refused as "this
    PDF has no text layer (it looks scanned); Requel doesn't read text from images";
  - an encrypted PDF that needs a password is refused; one with only an owner password (printing
    or copying restrictions) is read.
- Text from either reader goes through the same `maxTextChars` check as pasted text.

### Media types and upload

- `MEDIA_TYPES` gains `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
  and `application/pdf`; `mediaTypeOf` maps `.docx` and `.pdf`, and refuses `.doc` with the
  "save it as .docx" message.
- The session stores the original media type and file name, and the converted Markdown as its
  text, so excerpts are checked against what the model read.
- **`StartDocumentImportInput.contentBase64`:** the file's bytes, base64. With it, `text` must be
  empty, and `fileName` or `mediaType` names the type. The decoded size counts against
  `max-upload-bytes`. The multipart path and this one share the reader call.
- The size limit and the multipart limits stay at 10 MB.

### CLI

- `requel import start --file spec.docx` (or `.pdf`) sends `contentBase64` with the file name;
  `.md` and `.txt` keep sending `text`. Any other extension is refused locally, as today.
- MCP gets `contentBase64` through the command's input schema, with no MCP code change.

### UI

- The upload's `accept` comes from `availability.mediaTypes` plus their extensions, so the Import
  page takes `.docx` and `.pdf` with no other change; the hint lists the four types.

### Jar size

- `poi-ooxml` (with `poi-ooxml-lite`, `xmlbeans`, `commons-compress`) and `pdfbox` (with
  `fontbox`) add about 15 MB to the jar. The PR states the measured change.
- Version: POI 6.0.0 if it builds and runs on Java 17, otherwise 5.5.1; PDFBox 3.0.8. Versions in
  the root `pom.xml` `dependencyManagement`.

## Steps

1. Root `pom.xml`: manage `poi-ooxml` and `pdfbox`; service-impl depends on both.
2. `DocumentTextReader`, `DocumentReaders`, the text reader moved out of the registrar.
3. `DocxTextReader` with the zip limits; `PdfTextReader` with header and footer removal and the
   scanned check.
4. `DocumentImportService`: media types, `mediaTypeOf`, `.doc` refusal, `contentBase64` decode
   and read. Registrar's multipart path uses the readers.
5. `StartDocumentImportInput.contentBase64` with its schema description.
6. CLI: base64 for `.docx` and `.pdf`.
7. Angular: `accept` from availability; hint text; spec.
8. Test fixtures, generated in the tests (POI and PDFBox write them), so no binaries are checked
   in except the scanned PDF and the zip bomb, which are built in code as well if practical.
9. Docs: AI_ASSISTANT_SETUP 11d (formats, limits, refusals), website AI review and integrations
   guides.

## Test plan

- **`DocxTextReaderTest`:** headings by level, bullet and numbered lists with nesting, a table
  with a `|` in a cell, header and footer skipped; an encrypted `.docx`, a `.doc`, a non-zip and a
  zip bomb (a highly compressible entry over the inflate ratio) refused with their messages.
- **`PdfTextReaderTest`:** a three-page PDF with a running header, a page-number footer and body
  text; reading order kept, header and footer dropped. A PDF of an image only is refused as
  scanned; a user-password PDF refused; an owner-password-only PDF read.
- **`DocumentImportServiceTest`/IT:** start with `contentBase64` for each type; base64 with text
  refused; decoded size over the limit refused; converted text over `maxTextChars` refused;
  media types in availability.
- **`DocumentImportIT`:** a `.docx` with headings and a table through the fake provider to
  candidates, with an excerpt from the table found (AC 1); the same for a PDF.
- **Registrar multipart:** a `.docx` and a PDF through the multipart path (MockMvc).
- **CLI `ImportCommandTest`:** `.docx` sends `contentBase64` and the file name; `.doc` refused.
- **Angular:** the file input accepts the four types from availability.
- **e2e:** upload a small `.docx` built in the test, with AI off: the import is refused for AI
  being off, not for the file type, which shows the type is accepted end to end. (With AI off
  there is no extraction to review; the extraction path is covered by the IT.)

## Out of scope

- OCR, `.doc`, `.odt`, `.rtf`, HTML, `.pptx`, spreadsheets.
- Images, footnotes, comments and tracked changes in a `.docx`; headings in a PDF.
- A multipart client in the CLI.

## Risks

- **Reading order in multi-column PDFs.** `setSortByPosition` reads across columns on some
  layouts. Accepted: the user reviews every candidate, and an excerpt the model got from
  interleaved text shows as not found.
- **Heading detection relies on built-in styles.** A `.docx` that formats headings by hand (bold,
  large) comes through as paragraphs. Accepted; noted in the guide.
- **POI 6.0.0 is a new major.** Fall back to 5.5.1 if it misbehaves on Java 17.
- **Jar size.** About 15 MB; stated in the PR.
- **Memory.** PDFBox's mixed memory setting and POI's entry limits bound what a 10 MB upload can
  inflate to.

## Acceptance criteria → where

| AC | Where |
|---|---|
| A `.docx` with headings and a table, and a PDF, keep the headings and yield candidates | `DocxTextReaderTest`, `PdfTextReaderTest`, `DocumentImportIT` |
| A scanned PDF is refused with a message naming the problem | `PdfTextReaderTest`, service IT |
| A zip-bomb `.docx` is refused | `DocxTextReaderTest` |
| UI and REST upload accept the two types; jar size noted | Angular spec, registrar MockMvc test, e2e; PR body |
