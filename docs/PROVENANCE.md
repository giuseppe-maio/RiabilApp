# Baseline provenance

Document version: **1.2**, verified on **November 23, 2026**.

Included files are copies of the version already verified in the project conversation. No new specification revision has been made to create this package.

## Reference documents

- [Functional analysis, v1.2](analisi/01_Analisi_funzionale_v1.2.pdf)
- [Technical analysis, v1.2](analisi/02_Analisi_tecnica_v1.2.pdf)
- [Requirements matrix, v1.2](analisi/03_Matrice_requisiti_v1.2.pdf)

## Formats and interpretation

The PDFs preserve the layout of the exported documents. The TXT files contain the paragraphs verified against the v1.2 originals, with table cells in reading order. Use the PDFs for table layouts and the JSON catalogs for links between entries. The SHA-256 checksums in the original manifest identify the files as delivered.

## Verification status

Baseline verification covered the source text, the matrix in both directions and a visual review of changed sections. See [the environment report](ENVIRONMENT.md) for software checks.

## Time-sensitive technical proposals

Check proposed library and runtime versions against the target environment before building. The technical catalog lists sources for checking availability and compatibility.

## English reading copies

The English TXT files in `analysis/` and JSON files in `catalogs/` are local, machine-assisted translations of the v1.2 snapshot. They are reading aids. The Italian originals in `analisi/` and `cataloghi/` and the original `manifesto.json` retain the source text, identifiers, diagram layout and checksums. Consult them to resolve any ambiguity. A translation does not change the recorded decisions or establish implementation status.

The [English migration notes](MIGRATION_NOTES.md) translate comments from the applied SQL files. The original scripts remain unchanged to preserve their Flyway checksums.
