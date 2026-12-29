import { el } from '../utils/dom.js';

export function createField({ label, name, control, hint = '', required = false, aside = null }) {
  const id = control.id || `${name}-input`;
  control.id = id;
  if (!control.getAttribute('aria-describedby')) {
    control.setAttribute('aria-describedby', `${id}-error`);
  }

  const errorNode = el('p', { class: 'field-error', id: `${id}-error`, hidden: true });
  const labelNode = el(
    'label',
    { class: 'field-label', for: id },
    label,
    required ? el('span', { class: 'field-required', 'aria-hidden': 'true' }, ' *') : null
  );

  const wrapper = el(
    'div',
    { class: 'field' },
    el('div', { class: 'field-top' }, labelNode, aside),
    control,
    hint ? el('p', { class: 'field-hint' }, hint) : null,
    errorNode
  );

  function setError(message) {
    errorNode.textContent = message || '';
    errorNode.hidden = !message;
    control.classList.toggle('is-invalid', Boolean(message));
    control.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  return { wrapper, setError, control };
}
