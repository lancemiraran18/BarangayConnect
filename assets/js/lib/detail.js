// Shows one record's details. On a wide screen they appear in a pane beside the list, so staff
// can click down the queue. On a narrow screen they open in a dialog.
const EMPTY = '<div class="pane-empty">Select a request from the list to see its details.</div>';

export function detailView({ pane, dialog, emptyHtml = EMPTY }) {
  const wide = () => window.matchMedia('(min-width: 1100px)').matches;
  pane.innerHTML = emptyHtml;
  return {
    get wide() { return wide(); },
    show(html) {
      if (wide()) {
        pane.innerHTML = html;
      } else {
        dialog.innerHTML = html;
        if (!dialog.open) dialog.showModal();
      }
    },
    close() {
      pane.innerHTML = emptyHtml;
      if (dialog.open) dialog.close();
    },
    onClick(handler) {
      pane.addEventListener('click', handler);
      dialog.addEventListener('click', handler);
    },
  };
}
