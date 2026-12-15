
// Default an untouched selection to the first permitted transition.
// Reject explicit selections that are no longer available.
export function resolveStatusSelection(selection, options) {
  if (!Array.isArray(options) || options.length === 0) {
    return '';
  }

  if (selection === '') {
    return options[0];
  }

  return options.includes(selection) ? selection : '';
}
