// 網站互動：導覽列捲動狀態與追蹤、語系選單收合、首屏後台分頁預覽、FAQ 分類篩選、區塊捲動淡入。
(() => {
  const header = document.querySelector('.site-header');
  if (header) {
    const update = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    window.addEventListener('scroll', update, { passive: true });
    update();
    if ('ResizeObserver' in window) {
      const setHeaderHeight = () => document.documentElement.style.setProperty(
        '--sticky-header-height', `${Math.ceil(header.getBoundingClientRect().height)}px`
      );
      new ResizeObserver(setHeaderHeight).observe(header);
    }
  }

  // 語系選單：點擊選單外或按 Esc 時收起
  const menu = document.querySelector('.lang-menu');
  if (menu) {
    document.addEventListener('click', (event) => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        menu.querySelector('summary')?.focus();
      }
    });
  }

  // 首屏示意圖：互動切換 消費分析 / 訂單對帳 / 匯出與備份
  const mockRoot = document.querySelector('[data-mock-root]');
  if (mockRoot) {
    const tabs = [...mockRoot.querySelectorAll('[data-mock-tab]')];
    const panels = [...mockRoot.querySelectorAll('[data-mock-panel]')];
    const activateMock = (index) => {
      for (const tab of tabs) {
        const active = tab.dataset.mockTab === index;
        tab.setAttribute('aria-selected', String(active));
        tab.classList.toggle('mock__tab--active', active);
      }
      for (const panel of panels) {
        panel.hidden = panel.dataset.mockPanel !== index;
      }
    };
    for (const tab of tabs) {
      tab.addEventListener('click', () => activateMock(tab.dataset.mockTab));
    }
  }

  // 常見問題：分類篩選頁籤
  const faqTabs = [...document.querySelectorAll('[data-faq-filter]')];
  const faqItems = [...document.querySelectorAll('.faq__item[data-faq-cat]')];
  if (faqTabs.length && faqItems.length) {
    const applyFaqFilter = (category) => {
      for (const tab of faqTabs) {
        tab.setAttribute('aria-selected', String(tab.dataset.faqFilter === category));
      }
      for (const item of faqItems) {
        const visible = category === 'all' || item.dataset.faqCat === category;
        item.hidden = !visible;
        if (!visible) item.open = false;
        else item.classList.add('is-visible');
      }
    };
    for (const tab of faqTabs) {
      tab.addEventListener('click', () => applyFaqFilter(tab.dataset.faqFilter));
    }
    applyFaqFilter('all');
  }

  // 導覽列捲動定位（Scroll Spy）
  const navLinks = [...document.querySelectorAll('.site-nav--pill .site-nav__link[href^="#"]')];
  if (navLinks.length && 'IntersectionObserver' in window) {
    const sections = navLinks
      .map((link) => ({ link, el: document.querySelector(link.getAttribute('href')) }))
      .filter((entry) => entry.el);
    if (sections.length) {
      const setActive = (activeLink) => {
        for (const { link } of sections) {
          link.classList.toggle('is-active', link === activeLink);
        }
      };
      const spy = new IntersectionObserver((entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) {
          const hit = sections.find((entry) => entry.el === visible[0].target);
          if (hit) setActive(hit.link);
        }
      }, { rootMargin: '-18% 0px -62% 0px' });
      for (const { el } of sections) spy.observe(el);
    }
  }

  // 捲動淡入
  const targets = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  targets.forEach((el) => observer.observe(el));
})();
