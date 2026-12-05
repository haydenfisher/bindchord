# Chord interaction map

A browser tool for making chord-style interaction maps of binder–target contacts: antibodies, Fabs, nanobodies or ligands on one side, target proteins on the other.

**[Open the tool →](https://haydenfisher.github.io/chord-interaction-map/)**

Unlike the usual chord-diagram functions, **each binder sector can be any width**, independent of the residue width. A binder no longer has to be as narrow as a single residue. Any molecule can also be drawn as its individual residues, on either side of the circle.

<p align="center">
  <img src="docs/example.svg" width="380" alt="Three binders drawn as wide sectors at the top, target residues around the rest of the circle, ribbons coloured by binder">
  <img src="docs/example-two-targets.svg" width="380" alt="A nanobody and a Fab drawn as residues at the top, two target proteins at the bottom, shared residues marked with dots">
</p>

The example data are synthetic.

## Use it

**Open the tool: https://haydenfisher.github.io/chord-interaction-map/**

Or download the repository and open `index.html` in a browser.

Everything runs in your browser. Structures and contact tables are never uploaded anywhere, so it is safe to use with unpublished structures.

1. Drop a **PDB or mmCIF file** on the page (gzipped is fine), type a PDB code to fetch it from RCSB, or paste a contact table.
2. Check which chains are binders and which are targets. Chains with the same name are merged, e.g. a Fab's heavy and light chains.
3. Choose how each molecule is drawn: as one sector of adjustable width, or as its residues.
4. Adjust the layout, colours, labels and filters.
5. Export as **SVG** (editable in Illustrator or Inkscape) or **PNG** (300–1200 dpi), sized to the printed width you set.

## Contacts from a structure

- Contacts are heavy-atom pairs between binder and target chains within a distance cutoff (default 4.0 Å). The weight of each residue pair is its number of atom pairs.
- The first model and the first alternate conformation are used. Hydrogens are ignored. Waters and common crystallisation additives (PEG, glycerol, sulphate, ions…) are excluded unless you include them; glycans and other ligands are kept.
- When a file holds several copies of the complex, one copy is selected automatically: the chains of each molecule that touch each other most. For a homodimer target, set both chains to target.
- Chain roles are guessed from molecule names (heavy/light chain, Fab, nanobody…). Names default to the molecule description in the file.
- Interaction types are **approximate**, from distances and atom types only:
  - salt bridge: Lys/Arg to Asp/Glu, ≤ 4 Å
  - H-bond: N/O pairs, ≤ 3.5 Å
  - hydrophobic: side-chain carbons
  - other: everything else

  Check key interactions with PDBePISA, PLIP or similar.
- The contact table is filled in from the structure and can be exported as CSV, e.g. for a supplementary table.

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

See [`examples/example_contacts.csv`](examples/example_contacts.csv).

## Features

- **Sectors:** each molecule drawn as one sector of any width, or as its residues; reorder molecules on each side
- **Several targets:** each target gets its own arc and name
- **Residue groups:** shade the residue track by domain, CDR or chain, using residue-number ranges, optionally limited to one molecule or chain
- **Ribbons:** coloured by top molecule, bottom molecule, residue group, interaction type (with legend) or one colour; width as an equal share or proportional to weight; ends ordered so ribbons don't cross at a sector
- **Filters:** hide ribbons below a weight, or hide interaction types
- **Shared residues:** mark residues contacted by more than one molecule on the other side (e.g. overlapping epitopes) with a dot and/or bold label
- **Print size:** set the printed width in mm; the page reports the printed font sizes in pt, and PNGs carry their dpi
- **Re-editable exports:** each SVG carries its settings, so dropping it back on the page restores the figure for editing
- **Palettes:** colour-blind-safe presets (Okabe–Ito, Tol bright)
- **Undo and redo:** Ctrl/Cmd+Z; settings are also kept in the browser and can be saved as JSON
- **Labels:** titles and molecule labels accept italic, bold, sub- and superscript, e.g. `<i>h</i>FcγRIIB`

## Hosting

The tool is a static page (`index.html` and the `js/` folder) with no build step. It makes no requests to other sites, except the optional fetch from RCSB.

To host it on GitHub Pages: push this repository to GitHub, then go to **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The page appears at `https://<username>.github.io/<repository>/`.

To run it locally with the separate script files, either open `index.html` directly, or serve the folder:

```bash
python3 -m http.server 8000
```

## Citation

If a figure made with this tool appears in your work, please cite it (see [`CITATION.cff`](CITATION.cff)):

> Fisher, H. (2026). *Chord interaction map* [software].

## Licence

MIT. See [`LICENSE`](LICENSE).
