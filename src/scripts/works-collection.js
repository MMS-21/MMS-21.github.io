const collection = document.getElementById('works-collection');
const trigger = document.getElementById('collection-open');

if (collection && trigger) {
  let previousOverflow = '';

  trigger.addEventListener('click', () => {
    if (collection.open) return;
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    collection.showModal();
    collection.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
  });

  collection.querySelector('.close-sheet').addEventListener('click', () => collection.close());
  collection.addEventListener('close', () => {
    document.documentElement.style.overflow = previousOverflow;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({ preventScroll: true });
  });
  collection.addEventListener('click', event => {
    if (event.target !== collection) return;
    const box = collection.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) collection.close();
  });
  collection.querySelectorAll('[data-collection-paper]').forEach(button => {
    button.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('project-preview', {
        detail: { index: Number(button.dataset.collectionPaper), trigger: button },
      }));
    });
  });
}
