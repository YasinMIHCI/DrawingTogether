import type { OriginApp } from './origins';

/**
 * « Où est l'outil X ? » : chaque outil d'ici, où le trouver (interface tactile / ordinateur)
 * et son nom ou son emplacement dans les applis d'où l'on vient (noms de leur interface anglaise,
 * la plus répandue ; « also » ajoute les noms français et les synonymes pour la recherche).
 */
type L = { fr: string; en: string };
export type OtherApp = Exclude<OriginApp, 'none'>;

export interface WhereEntry {
  id: string;
  name: L;
  /** Synonymes pour la recherche (toutes langues) */
  also?: string;
  touch: L;
  desktop: L;
  /** Commande de l'atelier : affiche son raccourci actuel */
  cmd?: string;
  apps: Partial<Record<OtherApp, string>>;
}

const MENU = { fr: 'Menu « ⋯ » (en haut)', en: '“⋯” menu (top)' };
const m = (fr: string, en: string): L => ({ fr: `${MENU.fr} › ${fr}`, en: `${MENU.en} › ${en}` });

export const WHERE: WhereEntry[] = [
  {
    id: 'brush', cmd: 'tool.brush',
    name: { fr: 'Pinceau', en: 'Brush' }, also: 'pen stylo crayon pencil brosse brush library bibliothèque',
    touch: { fr: 'Barre du bas › Pinceaux (choix du pinceau), ou Outils › Pinceau', en: 'Bottom bar › Brushes (pick a brush), or Tools › Brush' },
    desktop: { fr: 'Boîte à outils à gauche › Pinceau ; panneau Pinceaux à droite', en: 'Toolbox on the left › Brush; Brushes panel on the right' },
    apps: { procreate: 'Paint (brush icon) › Brush Library', ibis: 'Brush tool', clip: 'Pen (P) / Brush (B)', krita: 'Freehand Brush Tool (B)', photoshop: 'Brush Tool (B)', medibang: 'Brush tool', sai: 'Pen / Brush' },
  },
  {
    id: 'eraser', cmd: 'tool.eraser',
    name: { fr: 'Gomme', en: 'Eraser' }, also: 'erase effacer',
    touch: { fr: 'Barre du bas › 1er bouton (passe du pinceau à la gomme)', en: 'Bottom bar › first button (switches brush ↔ eraser)' },
    desktop: { fr: 'Boîte à outils › Gomme', en: 'Toolbox › Eraser' },
    apps: { procreate: 'Erase (eraser icon)', ibis: 'Eraser tool', clip: 'Eraser (E)', krita: 'Eraser mode (E)', photoshop: 'Eraser Tool (E)', medibang: 'Eraser tool', sai: 'Eraser' },
  },
  {
    id: 'size', cmd: 'brush.bigger',
    name: { fr: 'Taille et opacité du pinceau', en: 'Brush size and opacity' }, also: 'diamètre épaisseur transparence flow débit sliders curseurs',
    touch: { fr: 'Curseurs au-dessus de la barre du bas', en: 'Sliders above the bottom bar' },
    desktop: { fr: 'Barre d\'options en haut ; touches [ et ] pour la taille', en: 'Options bar at the top; [ and ] keys for size' },
    apps: { procreate: 'Sidebar sliders (size, opacity)', ibis: 'Brush size / opacity sliders', clip: 'Tool Property palette', krita: 'Toolbar: Size, Opacity ([ ])', photoshop: 'Options bar: Size, Opacity ([ ])', medibang: 'Brush size / opacity sliders', sai: 'Tool panel: Size, Density' },
  },
  {
    id: 'smoothing',
    name: { fr: 'Stabilisateur (lissage du trait)', en: 'Stabilizer (stroke smoothing)' }, also: 'streamline stabilization smoothing lissage correction tremblement',
    touch: { fr: 'Barre du bas › Pinceaux › Réglages avancés › Stabilisateur', en: 'Bottom bar › Brushes › Advanced settings › Stabilizer' },
    desktop: { fr: 'Panneau Pinceaux › Stabilisateur', en: 'Brushes panel › Stabilizer' },
    apps: { procreate: 'Brush Studio › Stroke path › StreamLine', ibis: 'Stabilizer', clip: 'Tool Property › Stabilization', krita: 'Tool Options › Brush Smoothing', photoshop: 'Options bar › Smoothing', medibang: 'Correction', sai: 'Stabilizer' },
  },
  {
    id: 'color',
    name: { fr: 'Couleur (roue, historique)', en: 'Color (wheel, history)' }, also: 'colour palette nuancier color picker sélecteur disc disque',
    touch: { fr: 'Barre du bas › pastille de couleur', en: 'Bottom bar › color swatch' },
    desktop: { fr: 'Panneau Couleur à droite ; X échange les deux couleurs, D noir et blanc', en: 'Color panel on the right; X swaps colors, D resets to black and white' },
    apps: { procreate: 'Colors (swatch, top right)', ibis: 'Color window', clip: 'Color Wheel palette', krita: 'Advanced Color Selector', photoshop: 'Color Picker / Color panel', medibang: 'Color window', sai: 'Color Wheel' },
  },
  {
    id: 'eyedropper', cmd: 'tool.eyedropper',
    name: { fr: 'Pipette', en: 'Eyedropper' }, also: 'color sampler pick picker prélever couleur compte-gouttes',
    touch: { fr: 'Appui long sur la toile, ou Outils › Pipette', en: 'Long-press the canvas, or Tools › Eyedropper' },
    desktop: { fr: 'Alt + clic sur la toile, ou outil Pipette', en: 'Alt + click on the canvas, or the Eyedropper tool' },
    apps: { procreate: 'Touch and hold, or the square button in the sidebar', ibis: 'Eyedropper (long-press)', clip: 'Eyedropper (I, or Alt)', krita: 'Color Sampler (P, or Ctrl + click)', photoshop: 'Eyedropper Tool (I, or Alt + click)', medibang: 'Eyedropper tool', sai: 'Alt + click' },
  },
  {
    id: 'fill', cmd: 'tool.fill',
    name: { fr: 'Remplir (pot de peinture)', en: 'Fill (paint bucket)' }, also: 'bucket seau colordrop remplissage',
    touch: { fr: 'Barre du bas › Outils › Remplir', en: 'Bottom bar › Tools › Fill' },
    desktop: { fr: 'Boîte à outils › Remplir', en: 'Toolbox › Fill' },
    apps: { procreate: 'ColorDrop (drag the color onto the canvas)', ibis: 'Fill tool (bucket)', clip: 'Fill (G)', krita: 'Fill Tool (F)', photoshop: 'Paint Bucket Tool (G)', medibang: 'Bucket tool', sai: 'Bucket' },
  },
  {
    id: 'gradient', cmd: 'tool.gradient',
    name: { fr: 'Dégradé', en: 'Gradient' }, also: 'gradient fill dégradé linéaire radial',
    touch: { fr: 'Barre du bas › Outils › Dégradé', en: 'Bottom bar › Tools › Gradient' },
    desktop: { fr: 'Boîte à outils › Dégradé', en: 'Toolbox › Gradient' },
    apps: { clip: 'Gradient (G)', krita: 'Gradient Tool (G)', photoshop: 'Gradient Tool (G)' },
  },
  {
    id: 'shape', cmd: 'tool.shape',
    name: { fr: 'Figure (lignes droites, rectangles, ellipses)', en: 'Shape (straight lines, rectangles, ellipses)' }, also: 'quickshape ligne droite line rectangle ellipse cercle circle forme règle ruler',
    touch: { fr: 'Barre du bas › Outils › Figure', en: 'Bottom bar › Tools › Shape' },
    desktop: { fr: 'Boîte à outils › Figure', en: 'Toolbox › Shape' },
    apps: { procreate: 'QuickShape (hold at the end of a stroke)', ibis: 'Shape / Ruler tools', clip: 'Figure (U)', krita: 'Rectangle, Ellipse and Line tools', photoshop: 'Shape Tools (U)', medibang: 'Shape tools' },
  },
  {
    id: 'text', cmd: 'tool.text',
    name: { fr: 'Texte', en: 'Text' }, also: 'type écrire police font',
    touch: { fr: 'Barre du bas › Outils › Texte', en: 'Bottom bar › Tools › Text' },
    desktop: { fr: 'Boîte à outils › Texte', en: 'Toolbox › Text' },
    apps: { procreate: 'Actions › Add › Add Text', ibis: 'Text tool', clip: 'Text (T)', krita: 'Text Tool', photoshop: 'Type Tool (T)', medibang: 'Text tool' },
  },
  {
    id: 'select', cmd: 'tool.select',
    name: { fr: 'Sélection (rectangle, ellipse, lasso, baguette magique)', en: 'Selection (rectangle, ellipse, lasso, magic wand)' }, also: 'selection marquee lasso magic wand baguette',
    touch: { fr: 'Barre du bas › Outils › Zone de sélection, puis la forme dans la bande d\'options', en: 'Bottom bar › Tools › Selection, then the shape in the options strip' },
    desktop: { fr: 'Boîte à outils › Zone de sélection ; menu Sélection', en: 'Toolbox › Selection; Select menu' },
    apps: { procreate: 'Selections (S icon): Automatic, Freehand, Rectangle, Ellipse', ibis: 'Lasso / Magic Wand tools', clip: 'Selection (M), Auto select (W)', krita: 'Selection tools (Rectangle, Freehand, Magic wand…)', photoshop: 'Marquee (M), Lasso (L), Magic Wand (W)', medibang: 'Select, Lasso, Magic Wand tools', sai: 'Selection, Lasso, Magic Wand' },
  },
  {
    id: 'smartLasso', cmd: 'tool.smartLasso',
    name: { fr: 'Lasso dessin (colorier sans déborder)', en: 'Drawing lasso (color inside the lines)' }, also: 'auto select reference lineart encrage contour fermé colorier coloring',
    touch: { fr: 'Barre du bas › Outils › Lasso dessin', en: 'Bottom bar › Tools › Drawing lasso' },
    desktop: { fr: 'Menu Sélection › Lasso dessin', en: 'Select menu › Drawing lasso' },
    apps: { procreate: 'Selections › Automatic', ibis: 'Magic Wand (reference layer)', clip: 'Auto select (refer to other layers)', krita: 'Contiguous / Similar Color Selection', photoshop: 'Magic Wand / Object Selection' },
  },
  {
    id: 'transform', cmd: 'tool.transform',
    name: { fr: 'Déplacer / transformer', en: 'Move / transform' }, also: 'move free transform rotation rotate scale échelle déformer distort arrow flèche',
    touch: { fr: 'Barre du bas › Outils › Déplacer / Transformer', en: 'Bottom bar › Tools › Move / Transform' },
    desktop: { fr: 'Boîte à outils › Déplacer / Transformer', en: 'Toolbox › Move / Transform' },
    apps: { procreate: 'Transform (arrow icon)', ibis: 'Transform / Move tools', clip: 'Move layer (K), Free Transform (Ctrl+T)', krita: 'Move (T), Transform (Ctrl+T)', photoshop: 'Move (V), Free Transform (Ctrl+T)', medibang: 'Move / Transform tools', sai: 'Transform (Ctrl+T)' },
  },
  {
    id: 'liquify', cmd: 'tool.liquify',
    name: { fr: 'Liquéfier', en: 'Liquify' }, also: 'fluidité warp déformer pousser push',
    touch: { fr: 'Barre du bas › Outils › Liquéfier', en: 'Bottom bar › Tools › Liquify' },
    desktop: { fr: 'Boîte à outils › Liquéfier', en: 'Toolbox › Liquify' },
    apps: { procreate: 'Adjustments › Liquify', ibis: 'Liquify', clip: 'Liquify (Blend tools)', krita: 'Transform Tool › Liquify', photoshop: 'Filter › Liquify (Shift+Ctrl+X)' },
  },
  {
    id: 'smudge',
    name: { fr: 'Étaler, mélanger (doigt)', en: 'Smudge, blend (finger)' }, also: 'smudge blend blur estompe estomper doigt mélange mixer flouter',
    touch: { fr: 'Barre du bas › Pinceaux › catégorie Mélange', en: 'Bottom bar › Brushes › Blend category' },
    desktop: { fr: 'Panneau Pinceaux › catégorie Mélange', en: 'Brushes panel › Blend category' },
    apps: { procreate: 'Smudge (finger icon)', ibis: 'Smudge / Blur tools', clip: 'Blend tool (J)', krita: 'Smudge brush presets', photoshop: 'Smudge Tool / Mixer Brush', medibang: 'Blur / Smudge brushes', sai: 'Blur / Water brushes' },
  },
  {
    id: 'filters',
    name: { fr: 'Filtres : flou, netteté, bruit, mosaïque…', en: 'Filters: blur, sharpen, noise, pixelate…' }, also: 'filter gaussian blur flou gaussien sharpen pixelate mosaïque noise grain postériser sépia invert niveaux de gris grayscale',
    touch: { fr: 'Barre du bas › Outils › Filtres ou Effet', en: 'Bottom bar › Tools › Filters or Effect' },
    desktop: { fr: 'Menu Filtres', en: 'Filters menu' },
    apps: { procreate: 'Adjustments (magic wand icon)', ibis: 'Filter', clip: 'Filter menu', krita: 'Filter menu', photoshop: 'Filter menu', medibang: 'Filter', sai: 'Filter menu' },
  },
  {
    id: 'adjust', cmd: 'filter.hueSaturation',
    name: { fr: 'Teinte, saturation, luminosité, contraste', en: 'Hue, saturation, brightness, contrast' }, also: 'adjustments ajustements hsb hsl hsv couleurs correction tonal',
    touch: { fr: 'Barre du bas › Outils › Filtres', en: 'Bottom bar › Tools › Filters' },
    desktop: { fr: 'Menu Filtres › Teinte / saturation, Luminosité / contraste', en: 'Filters menu › Hue / saturation, Brightness / contrast' },
    apps: { procreate: 'Adjustments › Hue, Saturation, Brightness', ibis: 'Filter › Hue / Saturation', clip: 'Edit › Tonal Correction', krita: 'Filter › Adjust › HSV Adjustment', photoshop: 'Image › Adjustments › Hue/Saturation (Ctrl+U)', medibang: 'Filter › Hue', sai: 'Filter › Hue and Saturation' },
  },
  {
    id: 'layers', cmd: 'layer.new',
    name: { fr: 'Calques (nouveau, dupliquer, fusionner, opacité)', en: 'Layers (new, duplicate, merge, opacity)' }, also: 'layer calque merge fusionner duplicate dupliquer opacity',
    touch: { fr: 'Barre du bas › Calques, puis le bouton d\'options du calque', en: 'Bottom bar › Layers, then the layer options button' },
    desktop: { fr: 'Panneau Calques à droite ; menu Calque', en: 'Layers panel on the right; Layer menu' },
    apps: { procreate: 'Layers (two squares icon)', ibis: 'Layer window', clip: 'Layer palette', krita: 'Layers docker', photoshop: 'Layers panel (F7)', medibang: 'Layer window', sai: 'Layer panel' },
  },
  {
    id: 'blend',
    name: { fr: 'Mode de fusion du calque', en: 'Layer blend mode' }, also: 'blending mode multiply multiplier produit overlay incrustation screen superposition add',
    touch: { fr: 'Calques › options du calque › Mode de fusion', en: 'Layers › layer options › Blend mode' },
    desktop: { fr: 'Panneau Calques › Mode de fusion', en: 'Layers panel › Blend mode' },
    apps: { procreate: 'Layers › tap the “N”', ibis: 'Layer window › Blending mode', clip: 'Layer palette › Blending mode', krita: 'Layers docker › Blending mode', photoshop: 'Layers panel › Blend Mode', medibang: 'Layer › Blend', sai: 'Layer panel › Mode' },
  },
  {
    id: 'clip', cmd: 'layer.clip',
    name: { fr: 'Masque d\'écrêtage', en: 'Clipping mask' }, also: 'clipping clip mask inherit alpha hériter',
    touch: { fr: 'Calques › options du calque › Masque d\'écrêtage', en: 'Layers › layer options › Clipping mask' },
    desktop: { fr: 'Menu Calque › Masque d\'écrêtage', en: 'Layer menu › Clipping mask' },
    apps: { procreate: 'Layer options › Clipping Mask', ibis: 'Layer window › Clipping', clip: 'Clip to layer below', krita: 'Inherit Alpha', photoshop: 'Create Clipping Mask (Alt+Ctrl+G)', medibang: 'Layer › Clipping', sai: 'Clipping Group' },
  },
  {
    id: 'alphaLock', cmd: 'layer.alphaLock',
    name: { fr: 'Verrouiller les pixels transparents', en: 'Lock transparent pixels' }, also: 'alpha lock protect alpha preserve opacity transparency verrou',
    touch: { fr: 'Calques › options du calque › Verrouiller les pixels transparents', en: 'Layers › layer options › Lock transparent pixels' },
    desktop: { fr: 'Menu Calque › Verrouiller les pixels transparents', en: 'Layer menu › Lock transparent pixels' },
    apps: { procreate: 'Alpha Lock (swipe right on a layer with two fingers)', ibis: 'Protect Alpha', clip: 'Lock transparent pixels', krita: 'Alpha Lock', photoshop: 'Lock transparent pixels (/)', medibang: 'Protect Alpha', sai: 'Preserve Opacity' },
  },
  {
    id: 'groups', cmd: 'layer.groupBelow',
    name: { fr: 'Groupes de calques (dossiers)', en: 'Layer groups (folders)' }, also: 'group folder dossier set',
    touch: { fr: 'Calques › options du calque › Grouper avec le calque du dessous', en: 'Layers › layer options › Group with the layer below' },
    desktop: { fr: 'Menu Calque › Grouper avec le calque du dessous', en: 'Layer menu › Group with the layer below' },
    apps: { procreate: 'Layers › select layers › Group', ibis: 'Layer folder', clip: 'Layer folder', krita: 'Group Layer (Ctrl+G)', photoshop: 'Group Layers (Ctrl+G)', medibang: 'Layer folder', sai: 'Layer folder' },
  },
  {
    id: 'symmetry', cmd: 'view.symX',
    name: { fr: 'Symétrie', en: 'Symmetry' }, also: 'mirror miroir drawing guide symmetry ruler mandala',
    touch: { fr: 'Bande d\'options du pinceau › Symétrie', en: 'Brush options strip › Symmetry' },
    desktop: { fr: 'Menu Affichage › Symétrie gauche-droite / haut-bas', en: 'View menu › Left-right / top-bottom symmetry' },
    apps: { procreate: 'Actions › Canvas › Drawing Guide › Symmetry', ibis: 'Ruler › Symmetry ruler', clip: 'Symmetrical ruler', krita: 'Multibrush tool, or the mirror buttons', photoshop: 'Paint Symmetry (butterfly icon, options bar)', medibang: 'Symmetry ruler' },
  },
  {
    id: 'grid', cmd: 'view.grid',
    name: { fr: 'Grille', en: 'Grid' }, also: 'grid guide repères perspective',
    touch: m('Afficher la grille', 'Show grid'),
    desktop: { fr: 'Menu Affichage › Afficher la grille', en: 'View menu › Show grid' },
    apps: { procreate: 'Drawing Guide › 2D Grid', clip: 'View › Grid', krita: 'View › Show Grid', photoshop: 'View › Show › Grid', medibang: 'Grid' },
  },
  {
    id: 'flipView', cmd: 'view.flip',
    name: { fr: 'Retourner la vue (miroir)', en: 'Flip the view (mirror)' }, also: 'flip canvas mirror horizontal retourner miroir',
    touch: m('Retourner la vue', 'Flip view'),
    desktop: { fr: 'Menu Affichage › Retourner la vue', en: 'View menu › Flip view' },
    apps: { procreate: 'Actions › Canvas › Flip canvas horizontally', ibis: 'Canvas › Flip horizontal', clip: 'View › Rotate/Invert › Flip horizontal', krita: 'Mirror View (M)', photoshop: 'View › Flip Horizontal', medibang: 'View › Flip horizontal', sai: 'Flip horizontally (H)' },
  },
  {
    id: 'rotateView', cmd: 'view.rotateLeft',
    name: { fr: 'Zoomer, pivoter la vue', en: 'Zoom, rotate the view' }, also: 'zoom rotate rotation pan navigate hand main déplacer la vue',
    touch: { fr: 'Deux doigts : pincer pour zoomer, tourner pour pivoter, glisser pour déplacer', en: 'Two fingers: pinch to zoom, twist to rotate, drag to pan' },
    desktop: { fr: 'Ctrl + molette : zoom ; Espace + glisser : déplacer ; Maj + Espace + glisser : pivoter', en: 'Ctrl + wheel: zoom; Space + drag: pan; Shift + Space + drag: rotate' },
    apps: { procreate: 'Two-finger pinch and twist', ibis: 'Two-finger pinch and twist', clip: 'Rotate (R), Hand (Space)', krita: '4 / 6, Shift + Space + drag', photoshop: 'Rotate View Tool (R), Hand (Space)', medibang: 'Two-finger pinch and twist', sai: 'Space + drag' },
  },
  {
    id: 'reference', cmd: 'view.reference',
    name: { fr: 'Image de référence', en: 'Reference image' }, also: 'reference companion modèle photo sub view',
    touch: m('Image de référence', 'Reference image'),
    desktop: { fr: 'Menu Affichage › Image de référence', en: 'View menu › Reference image' },
    apps: { procreate: 'Actions › Canvas › Reference', clip: 'Sub View palette', krita: 'Reference Images Tool' },
  },
  {
    id: 'canvasSize', cmd: 'image.canvasSize',
    name: { fr: 'Taille de la toile, rogner', en: 'Canvas size, crop' }, also: 'canvas size crop resize recadrer rogner trim',
    touch: m('Taille de la toile / Rogner à la sélection', 'Canvas size / Crop to selection'),
    desktop: { fr: 'Menu Image › Taille de la toile, Rogner à la sélection', en: 'Image menu › Canvas size, Crop to selection' },
    apps: { procreate: 'Actions › Canvas › Crop & Resize', ibis: 'Canvas › Canvas size / Trim', clip: 'Edit › Change Canvas Size', krita: 'Image › Resize Canvas (Ctrl+Alt+C)', photoshop: 'Image › Canvas Size (Alt+Ctrl+C), Crop Tool (C)', medibang: 'Edit › Canvas size', sai: 'Canvas › Canvas Size' },
  },
  {
    id: 'imageSize', cmd: 'image.scale',
    name: { fr: 'Taille de l\'image (redimensionner)', en: 'Image size (resample)' }, also: 'image size scale resample résolution resolution dpi',
    touch: m('Taille de l\'image', 'Image size'),
    desktop: { fr: 'Menu Image › Taille de l\'image', en: 'Image menu › Image size' },
    apps: { procreate: 'Actions › Canvas › Crop & Resize (Resample)', clip: 'Edit › Change Image Resolution', krita: 'Image › Scale Image (Ctrl+Alt+I)', photoshop: 'Image › Image Size (Alt+Ctrl+I)', sai: 'Canvas › Resolution' },
  },
  {
    id: 'timelapse', cmd: 'file.timelapse',
    name: { fr: 'Time-lapse', en: 'Time-lapse' }, also: 'timelapse vidéo video replay enregistrement recording',
    touch: m('Exporter le time-lapse', 'Export time-lapse'),
    desktop: { fr: 'Menu Fichier › Exporter le time-lapse', en: 'File menu › Export time-lapse' },
    apps: { procreate: 'Actions › Video › Time-lapse Replay / Export', ibis: 'My Gallery › video (recorded automatically)', clip: 'File › Timelapse', krita: 'Recorder docker' },
  },
  {
    id: 'export', cmd: 'file.exportPng',
    name: { fr: 'Exporter (PNG, JPG, PSD)', en: 'Export (PNG, JPG, PSD)' }, also: 'export save enregistrer partager share psd png jpg jpeg',
    touch: { fr: 'Bouton Fichier (en haut) › Exporter', en: 'File button (top) › Export' },
    desktop: { fr: 'Menu Fichier › Exporter', en: 'File menu › Export' },
    apps: { procreate: 'Actions › Share', ibis: 'Save as PNG / Transparent PNG', clip: 'File › Export', krita: 'File › Export', photoshop: 'File › Export / Save a Copy', medibang: 'File › Export', sai: 'File › Save As' },
  },
  {
    id: 'import', cmd: 'file.import',
    name: { fr: 'Importer une image', en: 'Import an image' }, also: 'insert photo place import image ajouter add',
    touch: { fr: 'Bouton Fichier (en haut) › Importer une image', en: 'File button (top) › Import an image' },
    desktop: { fr: 'Menu Fichier › Importer une image (ou glisser le fichier sur la toile)', en: 'File menu › Import an image (or drop the file on the canvas)' },
    apps: { procreate: 'Actions › Add › Insert a photo / file', ibis: 'Add photo layer', clip: 'File › Import', krita: 'Layer › Import', photoshop: 'File › Place Embedded', medibang: 'Add image' },
  },
  {
    id: 'undo', cmd: 'edit.undo',
    name: { fr: 'Annuler, rétablir', en: 'Undo, redo' }, also: 'undo redo annuler rétablir retour',
    touch: { fr: 'Tape à deux doigts / à trois doigts, ou les flèches en haut', en: 'Two-finger tap / three-finger tap, or the arrows at the top' },
    desktop: { fr: 'Ctrl+Z / Ctrl+Maj+Z', en: 'Ctrl+Z / Ctrl+Shift+Z' },
    apps: { procreate: 'Two-finger tap / three-finger tap', ibis: 'Two-finger tap', clip: 'Ctrl+Z / Ctrl+Y, two-finger tap', krita: 'Ctrl+Z / Ctrl+Shift+Z', photoshop: 'Ctrl+Z / Ctrl+Shift+Z', medibang: 'Undo / Redo buttons', sai: 'Ctrl+Z / Ctrl+Y' },
  },
  {
    id: 'copy', cmd: 'edit.copy',
    name: { fr: 'Copier, coller', en: 'Copy, paste' }, also: 'copy paste copier coller cut couper',
    touch: m('Sélection › Copier / Coller', 'Selection › Copy / Paste'),
    desktop: { fr: 'Ctrl+C / Ctrl+V ; menu Édition', en: 'Ctrl+C / Ctrl+V; Edit menu' },
    apps: { procreate: 'Three-finger swipe down › Copy & Paste', ibis: 'Selection › Copy / Paste', clip: 'Ctrl+C / Ctrl+V', krita: 'Ctrl+C / Ctrl+V', photoshop: 'Ctrl+C / Ctrl+V', medibang: 'Edit › Copy / Paste', sai: 'Ctrl+C / Ctrl+V' },
  },
  {
    id: 'hideUi', cmd: 'view.panels',
    name: { fr: 'Masquer l\'interface (plein écran)', en: 'Hide the interface (full screen)' }, also: 'full screen plein écran hide ui canvas only',
    touch: { fr: 'Tape à quatre doigts (à activer dans Préférences › Atelier de dessin)', en: 'Four-finger tap (turn it on in Settings › Drawing studio)' },
    desktop: { fr: 'Touche Tab', en: 'Tab key' },
    apps: { procreate: 'Four-finger tap', clip: 'Tab', krita: 'Tab (canvas-only mode)', photoshop: 'Tab', sai: 'Tab' },
  },
  {
    id: 'quickMenu',
    name: { fr: 'Palette rapide', en: 'Quick palette' }, also: 'quickmenu quick menu pop-up palette radial',
    touch: { fr: 'Sur ordinateur seulement', en: 'On computers only' },
    desktop: { fr: 'Clic droit sur la toile', en: 'Right-click on the canvas' },
    apps: { procreate: 'QuickMenu', krita: 'Pop-up Palette (right-click)' },
  },
  {
    id: 'background', cmd: 'image.bgTransparent',
    name: { fr: 'Fond transparent', en: 'Transparent background' }, also: 'background fond transparent paper papier',
    touch: m('Fond › Transparent', 'Background › Transparent'),
    desktop: { fr: 'Menu Image › Fond transparent', en: 'Image menu › Transparent background' },
    apps: { procreate: 'Layers › untick Background color', ibis: 'Save as transparent PNG', clip: 'Hide the Paper layer', krita: 'Hide the Background layer', photoshop: 'Hide the Background layer', medibang: 'Transparent background' },
  },
];

/** Minuscules, sans accents : « Fluidité » trouve « fluidite ». */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Entrées qui contiennent tous les mots cherchés (dans n'importe quelle langue ou appli). */
export function searchWhere(query: string, entries: WhereEntry[] = WHERE): WhereEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return entries;
  return entries.filter((e) => {
    const hay = fold([e.name.fr, e.name.en, e.also ?? '', e.touch.fr, e.touch.en, e.desktop.fr, e.desktop.en, ...Object.values(e.apps)].join(' '));
    return words.every((w) => hay.includes(w));
  });
}
