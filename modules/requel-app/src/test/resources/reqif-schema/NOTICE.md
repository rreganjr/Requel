# ReqIF 1.2 schemas (test only)

Issue #512. `Project2ReqifXsltTest` and `ReportGenerationIT` validate the ReqIF export against these
schemas offline. A resource resolver maps each `schemaLocation` URL to the copy under the folder
named for its host. Nothing here ships in the application jar.

| Folder | Source | Terms |
| --- | --- | --- |
| `www.omg.org/spec/ReqIF/` | The OMG ReqIF 1.2 specification schemas, `reqif.xsd` (namespace `http://www.omg.org/spec/ReqIF/20110401/reqif.xsd`) and its XHTML `driver.xsd` | Copyright Object Management Group; published with the specification at https://www.omg.org/spec/ReqIF/, under the copyright notice in the specification document |
| `www.w3.org/2001/`, `www.w3.org/2009/01/` | W3C `xml.xsd` (the `xml:` attributes) | W3C Software and Document License, https://www.w3.org/copyright/software-license/ |
| `www.w3.org/TR/xhtml-modularization/SCHEMA/` | W3C XHTML Modularization 1.1 schema modules | W3C Software and Document License, https://www.w3.org/copyright/software-license/ |

The files are copied byte for byte from those URLs. To refresh them, fetch `reqif.xsd` and every
`schemaLocation` it reaches, and keep the host-and-path layout.
