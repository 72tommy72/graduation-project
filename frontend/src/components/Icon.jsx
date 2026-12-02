/** Icons that point somewhere, so they flip in right-to-left layouts. */
const DIRECTIONAL = /^(arrow_back|arrow_forward|arrow_right_alt|chevron_left|chevron_right|navigate_next|navigate_before|login|logout|send|east|west|undo|redo)$/;

/** A Material Symbols icon, referred to by its ligature name. */
export default function Icon({ name, className = '', ...props }) {
  return (
    <span className={`material-symbols-outlined ${DIRECTIONAL.test(name) ? 'rtl:-scale-x-100' : ''} ${className}`} aria-hidden="true" {...props}>
      {name}
    </span>
  );
}
