# Chord interaction map

A small browser tool for making chord-style interaction maps of binder–residue contacts: antibodies, Fabs, nanobodies or ligands on one side, the target protein's residues on the other.

Unlike the usual chord-diagram functions, **each binder sector can be any width**, independent of the residue width. A binder no longer has to be as narrow as a single residue.

<p align="center"><img src="docs/example.svg" width="420" alt="Example interaction map: three binders at the top, target residues around the rest of the circle, ribbons coloured by binder"></p>

The example data are synthetic.

## Use it

Open the hosted page (see *Hosting* below), or download `index.html` and open it in any browser. It works offline.

Everything runs in your browser. Your contact tables are never uploaded anywhere, so it is safe to use with unpublished structures.

1. Paste or load your contact table.
2. Set the binder width (in residue units: 1 = one residue), globally or per binder.
3. Adjust the layout, colours, labels and titles.
4. Export as **SVG** (editable in Illustrator or Inkscape) or **PNG** (2×, 4× or 8×).

## Input format

Long format, comma-, tab-, semicolon- or space-separated, one contact per row:

```csv
binder,residue,contacts,type
Nb-A,N24,3,H-bond
Nb-A,D27,2,Hydrophobic
Fab-C,Q61,5,Salt bridge
```

| Column | Required | Meaning |
|---|---|---|
| `binder` | yes | Binder name (also accepted: `source`, `partner`, `ligand`, `antibody`, `fab`, `nanobody`, `chain`) |
| `residue` | yes | Target residue label, e.g. `E55` or `A:E55`. The residue number is read from the last number in the label. |
| `weight` | no | Contact count, buried surface area, score… (also accepted: `contacts`, `count`, `bsa`, `area`, `value`) |
| `type` | no | Interaction type, for colouring ribbons by type |

An adjacency matrix also works (binders across the top, residues down the side, numbers in the cells), as used by R's `chordDiagram`. Repeated binder–residue pairs are summed.

See [`examples/example_contacts.csv`](examples/example_contacts.csv).

Contact lists can come from PDBePISA interface tables, ChimeraX `contacts` output, or your own analysis scripts. Reshape them to the columns above.

## Features

- Binder sector widths set globally or per binder; binder order adjustable
- Residue track shaded by group (domains, chains) defined by residue-number ranges
- Ribbons coloured by binder, residue group, interaction type (with legend) or a single colour
- Ribbon width as an equal share per residue, or proportional to weight
- Ribbon ends ordered so ribbons do not cross at a sector
- Control over radius, track thickness, gaps, rotation, opacity, outlines, ribbon bend, fonts and label distances
- Titles with italic, bold, sub- and superscript (`<i>h</i>FcγRIIB`)
- Hover over a residue or binder to highlight its ribbons
- Settings saved in the browser, and exportable as JSON to reproduce a figure later

## Hosting

The tool is a single static file, `index.html`, with no build step and no external requests.

To host it on GitHub Pages: push this repository to GitHub, then go to **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The page appears at `https://<username>.github.io/<repository>/`.

## Citation

If a figure made with this tool appears in your work, please cite it (see [`CITATION.cff`](CITATION.cff)):

> Fisher, H. (2026). *Chord interaction map* [software].

## Licence

MIT. See [`LICENSE`](LICENSE).
