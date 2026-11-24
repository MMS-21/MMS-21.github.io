const collection = document.getElementById('works-collection');
const trigger = document.getElementById('collection-open');

if (collection && trigger) {
  let previousOverflow = '';
  let closing = false;
  let drag = null;
  let suppressClick = false;
  const grip = collection.querySelector('.collection-grip');
  const content = collection.querySelector('.collection-content');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  async function returnToWorkbench() {
    if (closing || !collection.open) return;
    closing = true;
    if (!reduced.matches) {
      const offset = collection.style.transform || 'translateY(0)';
      await collection.animate([
        { transform: offset, opacity: 1 },
        { transform: 'translateY(100vh)', opacity: 0 },
      ], { duration: 260, easing: 'ease-in' }).finished;
    }
    collection.close();
  }

  trigger.addEventListener('click', () => {
    if (collection.open) return;
    closing = false;
    collection.style.transform = '';
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    collection.showModal();
    content.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
  });

  collection.querySelector('.close-sheet').addEventListener('click', returnToWorkbench);
  grip.addEventListener('click', () => {
    if (!suppressClick) void returnToWorkbench();
  });
  grip.addEventListener('pointerdown', event => {
    if (event.button !== 0 || closing) return;
    suppressClick = false;
    drag = { start: event.clientY, offset: 0 };
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', event => {
    if (!drag) return;
    drag.offset = Math.max(0, event.clientY - drag.start);
    if (drag.offset > 6) suppressClick = true;
    if (!reduced.matches) collection.style.transform = `translateY(${drag.offset}px)`;
  });
  grip.addEventListener('pointerup', () => {
    if (!drag) return;
    const offset = drag.offset;
    drag = null;
    if (offset >= 75) void returnToWorkbench();
    else collection.style.transform = '';
    setTimeout(() => { suppressClick = false; }, 0);
  });
  grip.addEventListener('pointercancel', () => {
    suppressClick = false;
    drag = null;
    collection.style.transform = '';
  });
  collection.addEventListener('cancel', event => {
    event.preventDefault();
    void returnToWorkbench();
  });
  collection.addEventListener('close', () => {
    document.documentElement.style.overflow = previousOverflow;
    collection.style.transform = '';
    closing = false;
    drag = null;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({ preventScroll: true });
  });
  collection.addEventListener('click', event => {
    if (event.target !== collection) return;
    const box = collection.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) void returnToWorkbench();
  });
  collection.querySelectorAll('[data-collection-paper]').forEach(button => {
    button.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('project-preview', {
        detail: { index: Number(button.dataset.collectionPaper), trigger: button },
      }));
    });
  });
}
