# BindChord

**Chord maps of what binds where.** (Formerly *Chord interaction map*; versions up to 1.1.0 were released under that name.)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24858295.svg)](https://doi.org/10.5281/zenodo.24858295)

A browser tool for making chord-style interaction maps of binder–target contacts: antibodies, Fabs, nanobodies, proteins or small-molecule ligands on one side, target proteins, DNA or RNA on the other.

**[Open the tool →](https://haydenfisher.github.io/bindchord/)**

Unlike the usual chord-diagram functions, **each binder sector can be any width**, independent of the residue width. A binder no longer has to be as narrow as a single residue. Any molecule can also be drawn as its individual residues, on either side of the circle.

<p align="center">
  <img src="docs/example.svg" width="380" alt="Three binders drawn as wide sectors at the top, target residues around the rest of the circle, ribbons coloured by binder">
  <img src="docs/example-two-targets.svg" width="380" alt="A nanobody and a Fab drawn as residues at the top, two target proteins at the bottom, shared residues marked with dots">
</p>

The example data above are synthetic. Real examples can be loaded from the PDB in the tool (see below).

## Use it

**Open the tool: https://haydenfisher.github.io/bindchord/**

Or download the repository and open `index.html` in a browser.

Everything runs in your browser. Structures and contact tables are never uploaded anywhere, so it is safe to use with unpublished structures. Only PDB codes you ask for are sent, to RCSB and (for PISA contacts) PDBe.

1. Drop a **PDB or mmCIF file** on the page (gzipped is fine), type a PDB code to fetch it from RCSB, or paste a contact table. PISA and PLIP reports can be dropped too.
2. Check which chains are binders and which are targets. Chains with the same name are merged, e.g. a Fab's heavy and light chains.
3. Choose how each molecule is drawn: as one sector of adjustable width, or as its residues. Click any sector or label in the figure to edit it in place.
4. Adjust the layout, colours, labels and filters.
5. Export as **SVG** (editable in Illustrator or Inkscape) or **PNG** (300–1200 dpi), sized to the printed width you set.

### Examples from the PDB

The **Examples from the PDB** menu (Structure section) fetches a structure from RCSB and sets up a figure:

| Entry | Complex | Shows |
|---|---|---|
| [6XDG](https://www.rcsb.org/structure/6XDG) | REGN10933 and REGN10987 Fabs on the SARS-CoV-2 RBD | two binders as wide sectors, shared residues |
| [3HFM](https://www.rcsb.org/structure/3HFM) | HyHEL-10 Fab on hen egg-white lysozyme | heavy and light chains drawn as residues |
| [1BRS](https://www.rcsb.org/structure/1BRS) | barnase–barstar | protein–protein, coloured by interaction type |
| [1IEP](https://www.rcsb.org/structure/1IEP) | ABL kinase with imatinib | a small-molecule ligand as the binder |
| [1AAY](https://www.rcsb.org/structure/1AAY) | Zif268 zinc fingers on DNA | protein–DNA, residue groups for the three fingers |
| [1URN](https://www.rcsb.org/structure/1URN) | U1A on an RNA hairpin | protein–RNA |

## Contacts from a structure

- Contacts are heavy-atom pairs between binder and target chains within a distance cutoff (default 4.0 Å). The weight of each residue pair is its number of atom pairs.
- **Predicted models** (AlphaFold, ColabFold, Boltz, Chai-1…): atoms below a minimum confidence (pLDDT, read from the B-factor column) can be ignored. The filter is set to 70 automatically when a file looks predicted (no experimental records, and B-factors between 0 and 100). An experimental structure that merely names a predictor, such as one solved with an AlphaFold starting model, is not filtered.
- The first model is used, and for each residue the alternate conformation with the highest occupancy. Hydrogens are ignored. Waters and common crystallisation additives (PEG, glycerol, sulphate, ions…) are excluded unless you include them; glycans and other ligands are kept.
- When a file holds several copies of the complex, one copy is selected automatically: the chains of each molecule that touch each other most. Copies that only meet through a crystal contact are left out.
- **Biological assemblies:** the *Copies* menu builds an assembly described in the file, for interfaces made by symmetry. It is used automatically when the file itself has no pair of chains (e.g. [1HHP](https://www.rcsb.org/structure/1HHP)). Symmetry copies are named as in the RCSB assembly files and PISA, e.g. `A-2`.
- Chain roles are guessed: antibody-like chains (heavy/light chain, Fab, nanobody…) are binders; with DNA or RNA, the protein is the binder and the nucleic acid the target; for a single protein with ligands, the drug-sized ligands are binders; for a homodimer, one chain goes on each side. Names default to the molecule description in the file.
- Small-molecule ligands get their own rows (chain·code, e.g. `A·STI`), so they can be binders or targets. Nucleotides are labelled by base, e.g. `G10`; modified residues (phosphoserine, damaged bases, the GFP chromophore…) are part of their chain.
- Copies of the same molecule that bind the same partner, such as a homodimer target or both strands of DNA, are kept together.
- Interaction types are **approximate**, from the positions of heavy atoms:
  - salt bridge: Lys, Arg or His to Asp, Glu, or a phosphate, sulfonate or carboxylate of any residue or ligand, ≤ 4 Å. Positive groups of ligands are not recognised.
  - H-bond: donor to acceptor ≤ 3.5 Å, with angles of at least 90° to the atoms bonded to each. In ligands, every N and O counts as both donor and acceptor.
  - hydrophobic: carbons bonded only to carbon or sulfur, outside the backbone, ≤ 4 Å
  - other: everything else

  Check key interactions with PDBePISA, PLIP or similar.
- **Buried area:** solvent-accessible area (Shrake–Rupley, 1.4 Å probe) that each side loses in the complex, shared out over residue pairs by giving every buried surface point to the atom that covers it most closely. The value of a pair is the sum of both sides. Choose *Buried area* as the weight in the Ribbons panel to draw it. Pairs without atoms within the cutoff are not listed, so the pairs add up to less than the whole interface (84 % for 1BRS).
- The contact table is filled in from the structure. Besides the columns that draw the figure, it records all interaction types found, the minimum distance, and the chain and residue name of both residues; these feed the supplementary table and the PyMOL/ChimeraX scripts.

## Contacts from PISA and PLIP

- **PISA by PDB code:** after fetching a PDB entry, set *Contacts from* to PISA to use the analysis published by [PDBe](https://www.ebi.ac.uk/pdbe/pisa/), with the same chain roles and names.
- **PISA files:** drop the JSON of the PDBe service (`https://www.ebi.ac.uk/pdbe/api/pisa/interfaces/1brs/1`) or the XML of the older server and CCP4. The XML lists only hydrogen bonds, salt bridges, disulfides and covalent bonds.
- **PLIP files:** drop the XML report. All its interaction types are kept, including π-stacking, π-cation, halogen bonds, water bridges and metal contacts.

## Comparing two structures

The **Compare** panel puts two figures side by side, e.g. wild type and mutant, or a model and a crystal structure. Make the first figure, keep it on the left, then load the second. Residues of both take the same place in both circles, contacts found in both can be greyed out, and a comparison table can be saved as CSV. Molecules are matched by name and residues by label, so give the same molecules the same names.

## Validation

BindChord 1.5.0 was compared with other programs on 216 PDB entries drawn at random in two sets of 108: antibody and other complexes, homo-oligomers, symmetric assemblies, ligands, DNA, RNA and cryo-EM structures. The rules for interaction types were revised on the first set; their figures below are from the second, which was not used for that.

- **Contacts (4.0 Å), against PISA 2.0:** of the 37,037 residue pairs PISA lists in 998 distinct interfaces of 165 entries (the others have none in PISA), BindChord finds 36,967 (99.8 %). The differences come from modified residues and ligands, which PISA leaves out or joins to a chain, and from pairs at exactly 4.00 Å. Atom counts can also differ where a file contains hydrogens, which PISA counts.
- **Interface area:** median difference 1.3 % from PISA and 0.3 % from PyMOL (largest interface of 68 entries). Larger differences occur where the programs treat modified residues or ligands differently.
- **Interaction types, by residue pair:**

  | | Compared with | Found by BindChord | Confirmed by the other program |
  |---|---|---|---|
  | H-bond | PISA | 79 % | 94 % |
  | Salt bridge | PISA | 99 % | 81 % |
  | H-bond | PLIP, proteins | 68 % | 69 % |
  | Salt bridge | PLIP, proteins | 72 % | 84 % |
  | Hydrophobic | PLIP, proteins | 99 % | 91 % |
  | H-bond | PLIP, ligands | 78 % | 67 % |
  | Salt bridge | PLIP, ligands | 62 % | 100 % |
  | Hydrophobic | PLIP, ligands | 98 % | 81 % |

  PISA and PLIP use longer distance limits for some of these, and different geometry.

Automated tests cover part of this and need only Node.js:

```bash
node --test tests/*.test.js
```

## Contact table format

One contact per row, comma-, tab-, semicolon- or space-separated:

```csv
binder,binder_residue,target,residue,contacts,type
Fab-C,H:Y100A,Receptor,F67,6,Hydrophobic
Nb-A,R52,Receptor,E48,5,Salt bridge
```

| Column | Required | Meaning |
|---|---|---|
| `binder` | yes | Binder name, top side (also: `source`, `partner`, `ligand`, `antibody`, `fab`, `nanobody`) |
| `residue` | yes* | Target residue, e.g. `E55`, `H100A` or `A:E55` |
| `target` | no | Target protein name, bottom side, for several targets (also: `antigen`, `protein`, `receptor`) |
| `binder_residue` | no | Binder residue, to draw binders as residues (also: `paratope`) |
| `weight` | no | Contact count, buried area, score… (also: `contacts`, `count`, `bsa`, `area`, `value`) |
| `type` | no | Interaction type, for colouring and filtering |

\* Either `residue` or `target` is needed.

- Residue labels are read as an optional chain prefix, a residue name, a number and an optional insertion code, so antibody numbering such as `H:Y100A` sorts correctly.
- An adjacency matrix also works (binders across the top, residues down the side), as used by R's `chordDiagram`.
- Repeated rows are summed.
- Decimal commas are read when columns are separated by semicolons, tabs or spaces. Rows without a binder or residue, and weights that are not numbers, are reported under the table.
- `ARG-52` is read as residue 52; `G-1` as residue −1.

See [`examples/example_contacts.csv`](examples/example_contacts.csv).

## Features

- **Sectors:** each molecule drawn as one sector of any width, or as its residues; reorder molecules on each side
- **Edit in place:** click a sector, residue or title in the figure to change its colour, label, width or order; drag a molecule along its side to reorder it
- **Several targets:** each target gets its own arc and name
- **Residue groups:** shade the residue track by domain, CDR or chain, using residue-number ranges, optionally limited to one molecule or chain
- **Ribbons:** coloured by top molecule, bottom molecule, residue group, interaction type (with legend) or one colour; width as an equal share or proportional to weight; ends ordered so ribbons don't cross at a sector
- **Filters:** hide ribbons below a weight, or hide interaction types
- **Shared residues:** mark residues contacted by more than one molecule on the other side (e.g. overlapping epitopes) with a dot and/or bold label
- **Crowded figures:** when residues are too close for their labels, labels shrink to fit (to 60 % at most) and the rest are skipped, keeping shared residues; or choose shrink only, skip only, or neither
- **PyMOL and ChimeraX scripts:** colour the same contacts on the 3D structure: molecules in their sector colours, contact residues as sticks, target residues in the colour of the binder that contacts them (shared residues in the mark colour when marking is on). For a PDB entry the script fetches the structure itself, and it rebuilds symmetry copies when an assembly is used
- **Supplementary table:** one row per residue pair with chains, residue names (e.g. Arg52), atom contacts, minimum distance, buried area and interaction types; as CSV, or copied as a formatted table that pastes into Word or Excel
- **Print size:** set the printed width in mm; the status bar reports the printed font sizes in pt, a Print size view shows the figure at that width, and PNGs carry their dpi
- **Re-editable exports:** each SVG carries its settings, so dropping it back on the page restores the figure for editing
- **Palettes:** colour-blind-safe presets (Okabe–Ito, Tol bright)
- **Undo and redo:** Ctrl/Cmd+Z; settings are also kept in the browser and can be saved as JSON
- **Labels:** titles and molecule labels accept italic, bold, sub- and superscript, e.g. `<i>h</i>FcγRIIB`

## Hosting

The tool is a static page (`index.html` and the `js/` folder) with no build step. It makes no requests to other sites, except the optional fetches from RCSB (PDB codes and the examples) and PDBe (PISA contacts).

To host it on GitHub Pages: push this repository to GitHub, then go to **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The page appears at `https://<username>.github.io/<repository>/`.

To run it locally with the separate script files, either open `index.html` directly, or serve the folder:

```bash
python3 -m http.server 8000
```

## Citation

If a figure made with this tool appears in your work, please cite it (see [`CITATION.cff`](CITATION.cff)):

> Fisher, H. (2026). *BindChord: chord maps of what binds where* [software]. Zenodo. https://doi.org/10.5281/zenodo.24858295

This DOI always points to the latest version. Each release also has its own DOI, listed on the [Zenodo record](https://doi.org/10.5281/zenodo.24858295).

## Licence

MIT. See [`LICENSE`](LICENSE).
