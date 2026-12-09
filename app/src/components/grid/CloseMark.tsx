/**
 * The close-decision mark: a small white diamond in the top right corner of a cell. White
 * with a dark ring reads on the red part and on the dark part of a cell, and it is a shape,
 * so it does not depend on colour. Drawn by CSS (styles/hand-grid.css); the cell's own name
 * and the legend carry the words.
 */
export function CloseMark() {
  return <span className="hand-grid-close" aria-hidden="true" />;
}
