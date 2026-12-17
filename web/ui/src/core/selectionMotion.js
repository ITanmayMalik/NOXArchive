/** Shared measured highlight for tabs, single-choice controls, navigation and option menus. */
export const SLIDER_GROUPS = [
  '[role="tablist"]', '.home-tabs', '.plan-cycle', '.compare-cycle',
  '.center-actions > [role="group"]', '.workspace-shortcut-popup-tabs', '.bulk-action-options',
  '.version-tabs', '.calendar-provider-tabs', '.vault-environments', '.jira-view-tabs', '[role="group"][aria-label="Zoom"]', '#main-nav', '#mobile-nav',
  '[role="menu"]:not(.reaction-picker):not(.sx-context)', '.version-list', '.conversation-list',
  '.faq-topic-nav', '.legal-topnav', '.legal-sidebar nav',
].join(',');
const ITEM = 'button,a,[role="tab"],[role="menuitem"]';
const ACTIVE = '[aria-selected="true"],[aria-pressed="true"],[aria-current="page"],.selected,.active';

export function startSelectionMotion() {
  const records = new Map(), memory = new Map();
  const controller = new AbortController(), { signal } = controller;
  let scheduled = 0, stopped = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const resize = new ResizeObserver(() => queue());
  const items = group => [...group.querySelectorAll(ITEM)].filter(el => el.closest(SLIDER_GROUPS) === group && !el.disabled && el.getAttribute('aria-disabled') !== 'true');
  const keyFor = group => group.id || `${group.closest('[popover],dialog')?.id || 'workspace'}:${group.getAttribute('aria-label') || [...group.classList].find(c => !/^(nox-|has-indicator)/.test(c)) || group.getAttribute('role')}`;
  const set = (group, name, value) => { if (group.style.getPropertyValue(name) !== value) group.style.setProperty(name, value); };
  function write(group, box) {
    set(group, '--slide-left', `${box.x}px`);
    set(group, '--slide-right', `${group.clientWidth - box.x - box.w}px`);
    set(group, '--slide-top', `${box.y}px`);
    set(group, '--slide-bottom', `${group.clientHeight - box.y - box.h}px`);
  }
  function place(record, target, instant = false) {
    const { group } = record;
    if (!group.isConnected || !group.getClientRects().length || !group.clientWidth) return;
    if (!target || !target.isConnected || !group.contains(target)) { record.target?.classList.remove('nox-slider-target'); record.target = null; set(group, '--slide-opacity', '0'); return; }
    const rect = group.getBoundingClientRect(), item = target.getBoundingClientRect();
    if (!item.width || !item.height) return;
    const box = { x: item.left - rect.left + group.scrollLeft - group.clientLeft, y: item.top - rect.top + group.scrollTop - group.clientTop, w: item.width, h: item.height };
    if (record.target !== target) {
      // A scrolled tab row must not leave the chosen tab off screen.
      if (group.scrollWidth > group.clientWidth + 1 && (item.left < rect.left || item.right > rect.right))
        group.scrollTo({ left: box.x - (group.clientWidth - box.w) / 2, behavior: instant || reduced.matches ? "auto" : "smooth" });
      record.target?.classList.remove('nox-slider-target');
      record.target = target;
    }
    if (!target.classList.contains('nox-slider-target')) target.classList.add('nox-slider-target');
    // The highlight takes the corners of whatever it sits behind: a pill behind a pill, rounded behind rounded.
    const shape = getComputedStyle(target);
    set(group, '--slide-radius', parseFloat(shape.borderTopLeftRadius) ? shape.borderRadius : '11px');
    set(group, '--slide-shape', shape.getPropertyValue('corner-shape') || 'round');
    if (record.box && !group.classList.contains('nox-slider-ready')) group.classList.add('nox-slider-ready');
    const old = record.box;
    if (old && Object.keys(box).every(k => Math.abs(box[k] - old[k]) < .25)) { write(group, box); set(group, '--slide-opacity', '1'); return; }
    set(group, '--slide-delay-left', old && box.x > old.x ? '65ms' : '0ms');
    set(group, '--slide-delay-right', old && box.x < old.x ? '65ms' : '0ms');
    set(group, '--slide-delay-top', old && box.y > old.y ? '65ms' : '0ms');
    set(group, '--slide-delay-bottom', old && box.y < old.y ? '65ms' : '0ms');
    if (instant || reduced.matches) group.classList.add('nox-slider-instant');
    write(group, box); set(group, '--slide-opacity', '1');
    record.box = box; memory.set(record.key, box);
    if (instant || reduced.matches) { void group.offsetWidth; group.classList.remove('nox-slider-instant'); }
    group.classList.add('nox-slider-ready');
  }
  function refresh(record, instant = false) {
    if (!record.group.classList.contains('nox-slider')) record.group.classList.add('nox-slider');
    if (record.group.dataset.selectionMotion !== 'true') record.group.dataset.selectionMotion = 'true';
    const options = items(record.group);
    for (const old of record.options ?? []) if (!options.includes(old)) resize.unobserve(old);
    record.options = options;
    for (const item of options) if (!item.classList.contains('nox-slider-item')) { item.classList.add('nox-slider-item'); resize.observe(item); }
    const selected = options.find(el => el.matches(ACTIVE));
    place(record, selected, instant);
  }
  function scan() {
    scheduled = 0;
    if (stopped) return;
    for (const [group, record] of records) if (!group.isConnected) { resize.unobserve(group); record.options?.forEach(el => resize.unobserve(el)); record.target?.classList.remove('nox-slider-target'); records.delete(group); }
    for (const group of document.querySelectorAll(SLIDER_GROUPS)) {
      let record = records.get(group);
      if (!record) {
        record = { group, key: keyFor(group), box: null, target: null };
        records.set(group, record); group.classList.add('nox-slider'); group.dataset.selectionMotion = 'true'; resize.observe(group);
        const previous = memory.get(record.key);
        if (previous && group.clientWidth) { record.box = previous; write(group, previous); group.classList.add('nox-slider-ready'); void group.offsetWidth; }
        refresh(record, !previous);
      } else refresh(record);
    }
    if (memory.size > 100) memory.delete(memory.keys().next().value);
  }
  function queue() { if (!scheduled && !stopped) scheduled = requestAnimationFrame(scan); }
  document.addEventListener('toggle', queue, { capture: true, signal });
  window.addEventListener('resize', queue, { signal });
  document.addEventListener('scroll', event => { const record = records.get(event.target); if (record) refresh(record, true); }, { capture: true, passive: true, signal });
  const changes = new MutationObserver(mutations => {
    if (mutations.some(m => m.type !== 'characterData' || m.target.parentElement?.closest(SLIDER_GROUPS))) queue();
  });
  changes.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-selected','aria-pressed','aria-current','class','hidden','open'] });
  document.fonts?.ready.then(queue); scan();
  return () => { stopped = true; controller.abort(); changes.disconnect(); resize.disconnect(); cancelAnimationFrame(scheduled); records.clear(); memory.clear(); };
}
