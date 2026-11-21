(() => {
  const shell = document.querySelector('.workspace-shell');
  const sidebar = shell?.querySelector('.workspace-sidebar');
  const toggle = shell?.querySelector('.mobile-menu');
  if (!sidebar || !toggle) return;

  const main = shell.querySelector('.workspace-main');
  const topbar = toggle.parentElement;
  const brand = sidebar.querySelector('.workspace-logo');
  const mobile = window.matchMedia('(max-width:650px)');
  const preferenceKey = 'repairSidebarCollapsed';
  let collapsed = false;
  let open = false;
  try { collapsed = window.localStorage.getItem(preferenceKey) === 'true'; } catch {}

  sidebar.id = 'workspace-sidebar';
  toggle.classList.add('sidebar-toggle');
  toggle.setAttribute('aria-controls', sidebar.id);
  toggle.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';

  sidebar.querySelectorAll('.workspace-nav a, .sidebar-bottom a, .sidebar-bottom button').forEach(link => {
    const textNodes = Array.from(link.childNodes).filter(node => node.nodeType === Node.TEXT_NODE);
    const label = textNodes.map(node => node.textContent).join('').trim();
    if (!label) return;
    link.setAttribute('aria-label', label);
    link.title = label;
    const text = document.createElement('span');
    text.className = 'sidebar-link-label';
    text.textContent = label;
    textNodes.forEach(node => node.remove());
    link.querySelectorAll('span').forEach(icon => icon.setAttribute('aria-hidden', 'true'));
    link.append(text);
  });

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'sidebar-close';
  close.setAttribute('aria-label', 'Close navigation');
  close.textContent = '×';
  sidebar.prepend(close);

  const backdrop = document.createElement('button');
  backdrop.type = 'button';
  backdrop.className = 'sidebar-backdrop';
  backdrop.setAttribute('aria-label', 'Close navigation');
  backdrop.tabIndex = -1;
  backdrop.hidden = true;
  shell.append(backdrop);

  function render() {
    if (mobile.matches && toggle.parentElement !== topbar) topbar.prepend(toggle);
    else if (!mobile.matches && toggle.parentElement !== sidebar) brand.insertAdjacentElement('afterend', toggle);
    const isOpen = mobile.matches && open;
    shell.classList.toggle('sidebar-collapsed', !mobile.matches && collapsed);
    shell.classList.toggle('sidebar-open', isOpen);
    toggle.setAttribute('aria-expanded', String(mobile.matches ? open : !collapsed));
    const action = mobile.matches ? (open ? 'Close navigation' : 'Open navigation') : (collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    toggle.setAttribute('aria-label', action);
    toggle.title = action;
    sidebar.inert = mobile.matches && !open;
    main.inert = isOpen;
    backdrop.hidden = !isOpen;
    document.body.classList.toggle('sidebar-scroll-locked', isOpen);
    if (isOpen) {
      sidebar.setAttribute('role', 'dialog');
      sidebar.setAttribute('aria-modal', 'true');
      sidebar.setAttribute('aria-label', 'Workspace navigation');
    } else {
      sidebar.removeAttribute('role');
      sidebar.removeAttribute('aria-modal');
      sidebar.removeAttribute('aria-label');
    }
  }

  function closeMobile(restoreFocus = true) {
    open = false;
    render();
    if (restoreFocus) toggle.focus();
  }
  toggle.addEventListener('click', () => {
    if (mobile.matches) {
      open = !open;
      render();
      if (open) close.focus();
    } else {
      collapsed = !collapsed;
      try { window.localStorage.setItem(preferenceKey, String(collapsed)); } catch {}
      render();
    }
  });
  close.addEventListener('click', () => closeMobile());
  backdrop.addEventListener('click', () => closeMobile());
  sidebar.addEventListener('click', event => {
    if (mobile.matches && event.target.closest('a')) closeMobile();
  });
  document.addEventListener('keydown', event => {
    if (!mobile.matches || !open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMobile();
    } else if (event.key === 'Tab') {
      const controls = Array.from(sidebar.querySelectorAll('a[href], button:not([disabled])'));
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }, true);
  mobile.addEventListener('change', () => {
    const focusWasInSidebar = sidebar.contains(document.activeElement);
    open = false;
    render();
    if (mobile.matches && focusWasInSidebar) toggle.focus();
  });
  render();
})();
