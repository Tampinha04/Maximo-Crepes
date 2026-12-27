// script.js — Máximo Crepes (corrigido UTF-8, FA6/FA5, acessibilidade)

$(document).ready(function () {
  const $body = $('body');
  const rootElement = document.documentElement;
  const $header = $('.site-header');
  const $preloader = $('#page_preloader');
  const $mobileMenu = $('#mobile_menu');
  const $mobileToggleButton = $('#mobile_btn');
  const $mobileToggleIcon = $mobileToggleButton.find('i');
  const $mobileNavLinks = $('#mobile_nav_list a');
  const $themeToggles = $('#theme_toggle, #mobile_theme_toggle');
  const $menuButton = $('.menu-button');
  const $dishesSection = $('#dishes');

  const $menuTabs = $('.menu-tab');
  const $menuCategories = $('.menu-category');
  const $menuTabsContainer = $('.menu-tabs');
  const $menuTabsPanel = $('.menu-tabs__panel');
  const $menuTabsToggle = $('.menu-tabs__toggle');
  const $menuTabsOverlay = $('.menu-tabs__overlay');
  let currentActiveMenuTab = null;
  let lastScrollY = window.pageYOffset || document.documentElement.scrollTop || 0;

  const sections = $('section');
  const anchoredSections = sections.filter(function () {
    const id = $(this).attr('id');
    return id && $(`.nav-item a[href="#${id}"]`).length;
  });

  const reduceMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  const mobileTabsQuery = window.matchMedia
    ? window.matchMedia('(max-width: 768px)')
    : null;

  // ---------- Navegação e botões ----------
  function setActiveNavigation() {
    if (!anchoredSections.length) return;

    const scrollPosition = $(window).scrollTop() + 110;
    $('.nav-item').removeClass('active');

    for (let index = anchoredSections.length - 1; index >= 0; index -= 1) {
      const $section = $(anchoredSections[index]);
      const sectionTop = $section.offset().top;
      const sectionId = $section.attr('id');
      if (scrollPosition >= sectionTop) {
        $(`.nav-item a[href="#${sectionId}"]`).parent().addClass('active');
        break;
      }
    }
  }

  function setHeaderOffset() {
    if (!$header.length) return;
    const headerHeight = $header.outerHeight();
    if (headerHeight) {
      rootElement.style.setProperty('--header-offset', `${headerHeight}px`);
    }
  }

  function hidePreloader() {
    if (!$preloader.length || $preloader.hasClass('is-hidden')) return;
    $preloader.addClass('is-hidden');
    setTimeout(function () {
      $preloader.remove();
    }, 650);
  }

  function schedulePreloaderHide() {
    const nextFrame = window.requestAnimationFrame || function (callback) {
      return window.setTimeout(callback, 16);
    };

    nextFrame(function () {
      nextFrame(hidePreloader);
    });
  }

  function updateHeaderVisibility() {
    if (!$header.length) return;

    const currentY = window.pageYOffset || document.documentElement.scrollTop || 0;
    const delta = currentY - lastScrollY;
    const threshold = 140;

    if ($mobileMenu.hasClass('ativo')) {
      $header.removeClass('is-hidden');
      lastScrollY = currentY;
      return;
    }

    if (currentY > threshold) {
      $header.addClass('is-floating');
    } else {
      $header.removeClass('is-floating');
    }

    if (delta > 4 && currentY > threshold + 20) {
      $header.addClass('is-hidden');
    } else if (delta < -4 || currentY <= threshold) {
      $header.removeClass('is-hidden');
    }

    lastScrollY = currentY <= 0 ? 0 : currentY;
  }

  function toggleMenuButtonVisibility() {
    if ($dishesSection.length === 0 || $menuButton.length === 0) return;

    const rect = $dishesSection[0].getBoundingClientRect();
    const isVisible = rect.top <= window.innerHeight && rect.bottom >= 0;
    $menuButton.toggleClass('hidden', !isVisible);
  }

  function getMenuCategoryOffset() {
    const rawValue = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue('--menu-category-offset');
    const numericValue = parseInt(rawValue, 10);
    return Number.isNaN(numericValue) ? 120 : numericValue;
  }

  // Mede o que fica fixo no topo (menu de categorias no celular, cabeçalho no
  // computador) para o título da seção parar logo abaixo. O CSS usa o mesmo valor.
  function syncMenuCategoryOffset() {
    if (!$menuTabsContainer.length || $menuTabsContainer.hasClass('is-open')) return;
    const tabs = $menuTabsContainer[0];
    const tabsStyle = window.getComputedStyle(tabs);
    const fixedHeight =
      tabsStyle.position === 'sticky'
        ? (parseInt(tabsStyle.top, 10) || 0) + tabs.offsetHeight
        : $header.outerHeight() || 0;
    rootElement.style.setProperty('--menu-category-offset', `${Math.ceil(fixedHeight) + 16}px`);
  }

  function scrollToCategory($section) {
    // Fecha a lista antes de medir: aberta, ela empurra as seções para baixo.
    closeMenuTabs();
    syncMenuCategoryOffset();
    window.scrollTo({
      top: Math.max(0, $section.offset().top - getMenuCategoryOffset()),
      behavior: reduceMotionQuery && reduceMotionQuery.matches ? 'auto' : 'smooth',
    });
  }

  function applyImageLoadingHints() {
    $('img').each(function () {
      if (!this.getAttribute('decoding')) {
        this.setAttribute('decoding', 'async');
      }
    });
  }

  // ---------- Abas do cardápio (tabs/dropdown) ----------
  function isDropdownTabsMode() {
    if (!$menuTabsToggle.length) return false;
    if (mobileTabsQuery && typeof mobileTabsQuery.matches === 'boolean') {
      return mobileTabsQuery.matches;
    }
    return $menuTabsToggle.is(':visible');
  }

  function setMenuTabsOpenState(isOpen) {
    if (!$menuTabsContainer.length || !$menuTabsToggle.length) return;

    const shouldOpen = Boolean(isOpen) && isDropdownTabsMode();

    $menuTabsContainer.toggleClass('is-open', shouldOpen);
    $menuTabsToggle.attr('aria-expanded', shouldOpen);

    if ($menuTabsPanel.length) {
      if (isDropdownTabsMode()) {
        $menuTabsPanel.attr('aria-hidden', !shouldOpen);
      } else {
        $menuTabsPanel.removeAttr('aria-hidden');
      }
    }

    if ($menuTabsOverlay.length) {
      if (shouldOpen) {
        $menuTabsOverlay.removeAttr('hidden');
      } else {
        $menuTabsOverlay.attr('hidden', 'hidden');
      }
    }
  }

  function openMenuTabs()  { setMenuTabsOpenState(true);  }
  function closeMenuTabs() { setMenuTabsOpenState(false); }

  function toggleMenuTabs() {
    if (!$menuTabsContainer.length || !$menuTabsToggle.length || !isDropdownTabsMode()) return;
    setMenuTabsOpenState(!$menuTabsContainer.hasClass('is-open'));
  }

  function centerMenuTab($tab) {
    if (!$tab || !$tab.length) return;

    const $scrollContainer = $tab.closest('.menu-tabs__panel').length
      ? $tab.closest('.menu-tabs__panel')
      : $tab.closest('.menu-tabs');

    if (!$scrollContainer.length) return;

    const container = $scrollContainer[0];
    if (!container || container.scrollWidth <= container.clientWidth) return;

    const tab = $tab[0];
    const containerRect = container.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const offset =
      tabRect.left -
      containerRect.left +
      container.scrollLeft -
      containerRect.width / 2 +
      tabRect.width / 2;

    const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);
    const nextScrollLeft = Math.min(maxScrollLeft, Math.max(0, offset));
    const shouldReduceMotion = Boolean(reduceMotionQuery && reduceMotionQuery.matches);

    if (typeof container.scrollTo === 'function' && !shouldReduceMotion) {
      container.scrollTo({ left: nextScrollLeft, behavior: 'smooth' });
      return;
    }

    if (!shouldReduceMotion && typeof $scrollContainer.stop === 'function' && typeof $scrollContainer.animate === 'function') {
      $scrollContainer.stop(true, false).animate({ scrollLeft: nextScrollLeft }, 240);
      return;
    }

    container.scrollLeft = nextScrollLeft;
  }

  function setActiveMenuTab() {
    if (!$menuTabs.length || !$menuCategories.length) return null;

    const scrollPosition = $(window).scrollTop() + getMenuCategoryOffset() + 2;
    let activeId = null;

    for (let i = $menuCategories.length - 1; i >= 0; i -= 1) {
      const $category = $($menuCategories[i]);
      const categoryTop = $category.offset().top;
      if (scrollPosition >= categoryTop) {
        activeId = $category.attr('id');
        break;
      }
    }

    $menuTabs.removeClass('active');
    if (activeId) {
      const $activeTab = $menuTabs.filter(`[data-target="#${activeId}"]`);
      $activeTab.addClass('active');

      if (activeId !== currentActiveMenuTab) {
        currentActiveMenuTab = activeId;
        centerMenuTab($activeTab);
      }
    } else {
      currentActiveMenuTab = null;
    }
    return activeId;
  }

  // ---------- Tema claro/escuro ----------
  function updateThemeToggleState(isDark) {
    $themeToggles.each(function () {
      const $toggle = $(this);
      const $srText = $toggle.find('.sr-only');
      const $stateText = $toggle.find('.theme-toggle__state');

      $toggle.attr('aria-pressed', isDark);
      $toggle.toggleClass('is-dark', isDark);

      if ($stateText.length) {
        $stateText.text(isDark ? 'Modo escuro' : 'Modo claro');
      }

      if ($srText.length) {
        $srText.text(isDark ? 'Ativar modo claro' : 'Ativar modo escuro');
      }
    });
  }

  function applyTheme(theme, options) {
    const normalizedTheme = theme === 'dark' ? 'dark' : 'light';

    $body.attr('data-theme', normalizedTheme);
    updateThemeToggleState(normalizedTheme === 'dark');
  }

  // Toda visita começa em modo claro. Se a pessoa trocar, a escolha vale para as
  // outras páginas até ela fechar a aba.
  const THEME_KEY = 'maximo-tema';

  function initTheme() {
    let saved = null;
    try {
      saved = sessionStorage.getItem(THEME_KEY);
    } catch (error) {
      saved = null;
    }
    applyTheme(saved === 'dark' ? 'dark' : 'light');
  }

  function switchTheme(theme, button) {
    try {
      sessionStorage.setItem(THEME_KEY, theme);
    } catch (error) {
      // Armazenamento bloqueado: a troca vale só nesta página.
    }

    const reduceMotion = Boolean(reduceMotionQuery && reduceMotionQuery.matches);
    if (!document.startViewTransition || reduceMotion) {
      applyTheme(theme);
      return;
    }

    const rect = (button.querySelector('.theme-toggle__icon') || button).getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    rootElement.classList.add('tema-trocando');
    const transition = document.startViewTransition(function () {
      applyTheme(theme);
    });
    transition.ready
      .then(function () {
        rootElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 620, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' }
        );
      })
      .catch(function () {
        // O navegador pulou a animação: o tema já foi trocado mesmo assim.
      });
    transition.finished.finally(function () {
      rootElement.classList.remove('tema-trocando');
    });
  }

  // ---------- Menu mobile ----------
  function setMobileIcon(open) {
    // Remove variações e aplica a que existir no seu projeto
    $mobileToggleIcon.removeClass('fa-x fa-xmark fa-times');
    // FA6
    if ($mobileToggleIcon.length && typeof $mobileToggleIcon.addClass === 'function') {
      $mobileToggleIcon.toggleClass('fa-xmark', open);
      // fallback FA5
      $mobileToggleIcon.toggleClass('fa-times', open && !$mobileToggleIcon.hasClass('fa-xmark'));
    }
  }

  function closeMobileMenu() {
    $mobileMenu.removeClass('ativo').attr('aria-hidden', true);
    setMobileIcon(false);
    $mobileToggleButton.attr('aria-label', 'Abrir menu de navegação');
  }

  // Init tema
  initTheme();

  $themeToggles.on('click', function () {
    const nextTheme = $body.attr('data-theme') === 'dark' ? 'light' : 'dark';
    switchTheme(nextTheme, this);
  });

  $mobileToggleButton.on('click', function () {
    const willOpen = !$mobileMenu.hasClass('ativo');
    $mobileMenu.toggleClass('ativo', willOpen).attr('aria-hidden', !willOpen);
    setMobileIcon(willOpen);
    $mobileToggleButton.attr('aria-label', willOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
  });

  $mobileNavLinks.on('click', function (event) {
    const target = $(this).attr('href');
    if (!target || target === '#') {
      closeMobileMenu();
      return;
    }
    if (!target.startsWith('#')) {
      closeMobileMenu();
      return;
    }
    event.preventDefault();
    const $targetElement = $(target);
    if ($targetElement.hasClass('menu-category')) {
      closeMobileMenu();
      scrollToCategory($targetElement);
      return;
    }
    if ($targetElement.length) {
      $('html, body').animate(
        { scrollTop: $targetElement.offset().top - 80 },
        500,
        function () { closeMobileMenu(); }
      );
    }
  });

  $menuTabs.on('click', function () {
    const $tab = $(this);
    const target = $tab.data('target');
    const usingDropdown = isDropdownTabsMode();
    if (!target) return;

    const $targetSection = $(target);
    const targetId = typeof target === 'string' ? target.replace('#', '') : null;

    if ($targetSection.length) {
      scrollToCategory($targetSection);
    }

    $menuTabs.removeClass('active');
    $tab.addClass('active');
    currentActiveMenuTab = targetId;
    centerMenuTab($tab);

    if (usingDropdown && $menuTabsToggle.length) {
      $menuTabsToggle[0].focus({ preventScroll: true });
    }
  });

  // ---------- Eventos de janela (com rAF-throttle leve) ----------
  let scrollScheduled = false;
  function onScrollRaf() {
    scrollScheduled = false;
    setActiveNavigation();
    toggleMenuButtonVisibility();
    updateHeaderVisibility();
    setActiveMenuTab();
  }

  $(window).on('scroll', function () {
    if (!scrollScheduled) {
      scrollScheduled = true;
      (window.requestAnimationFrame || setTimeout)(onScrollRaf, 16);
    }
  });

  $(window).on('resize orientationchange', function () {
    setHeaderOffset();
    setMenuTabsOpenState(false);
    syncMenuCategoryOffset();
    setActiveMenuTab();
  });

  if ($menuTabsToggle.length) {
    $menuTabsToggle.on('click', function (event) {
      event.preventDefault();
      toggleMenuTabs();
    });
  }

  if ($menuTabsOverlay.length) {
    $menuTabsOverlay.on('click', function () {
      closeMenuTabs();
    });
  }

  $(document).on('keydown', function (event) {
    if (event.key === 'Escape' && $menuTabsContainer.hasClass('is-open') && isDropdownTabsMode()) {
      closeMenuTabs();
      if ($menuTabsToggle.length) $menuTabsToggle.trigger('focus');
    }
  });

  // ---------- Estado inicial ----------
  setMenuTabsOpenState(false);
  setActiveNavigation();
  toggleMenuButtonVisibility();
  setHeaderOffset();
  updateHeaderVisibility();
  syncMenuCategoryOffset();
  setActiveMenuTab();
  applyImageLoadingHints();
  schedulePreloaderHide();
  $(window).one('load', hidePreloader);
});

// ---------- Tilt 3D, reveal on scroll e botões magnéticos ----------
(function () {
  const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Reveal on scroll (qualquer dispositivo)
  if (!reduceMotion && 'IntersectionObserver' in window) {
    const revealTargets = document.querySelectorAll(
      '.menu-card, .menu-category__header, .dish, .menu-header-copy, .testimonial-card, .testimonials-content, .localizacao-info, .localizacao-mapa, .comunidade-content, .comunidade-highlight, .sobre-imagem, .sobre-texto'
    );
    if (revealTargets.length) {
      const revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });

      revealTargets.forEach(function (el) {
        el.classList.add('reveal-on-scroll');
        revealObserver.observe(el);
      });
    }
  }

  if (!finePointer || reduceMotion) return;

  const home = document.getElementById('home');
  const banner = document.getElementById('banner');

  if (home && banner) {
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId = null;

    function animateTilt() {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      banner.style.transform =
        'perspective(1100px) rotateY(' + currentX.toFixed(2) + 'deg) rotateX(' + currentY.toFixed(2) + 'deg)';

      if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) {
        rafId = requestAnimationFrame(animateTilt);
      } else {
        rafId = null;
      }
    }

    function requestTilt() {
      if (!rafId) rafId = requestAnimationFrame(animateTilt);
    }

    home.addEventListener('mousemove', function (event) {
      const rect = banner.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ratioX = (event.clientX - rect.left) / rect.width - 0.5;
      const ratioY = (event.clientY - rect.top) / rect.height - 0.5;
      targetX = ratioX * 10;
      targetY = ratioY * -8;
      requestTilt();
    });

    home.addEventListener('mouseleave', function () {
      targetX = 0;
      targetY = 0;
      requestTilt();
    });
  }

  // Tilt 3D dos cards com brilho seguindo o cursor
  document.querySelectorAll('.menu-card, .dish, .testimonial-card').forEach(function (card) {
    card.addEventListener('mousemove', function (event) {
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (event.clientX - rect.left) / rect.width;
      const py = (event.clientY - rect.top) / rect.height;
      card.style.setProperty('--tilt-y', ((px - 0.5) * 10).toFixed(2) + 'deg');
      card.style.setProperty('--tilt-x', ((0.5 - py) * 8).toFixed(2) + 'deg');
      card.style.setProperty('--glare-x', (px * 100).toFixed(1) + '%');
      card.style.setProperty('--glare-y', (py * 100).toFixed(1) + '%');
    });

    card.addEventListener('mouseleave', function () {
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
    });
  });

  // Tilt 3D da foto do hero do cardápio
  const menuHero = document.querySelector('.menu-hero');
  const menuHeroShell = document.querySelector('.menu-hero__photo-shell');

  if (menuHero && menuHeroShell) {
    menuHero.addEventListener('mousemove', function (event) {
      const rect = menuHeroShell.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ratioX = (event.clientX - rect.left) / rect.width - 0.5;
      const ratioY = (event.clientY - rect.top) / rect.height - 0.5;
      menuHeroShell.style.transform =
        'perspective(1000px) rotateY(' + (ratioX * 8).toFixed(2) + 'deg) rotateX(' + (ratioY * -6).toFixed(2) + 'deg)';
    });

    menuHero.addEventListener('mouseleave', function () {
      menuHeroShell.style.transform = '';
    });
  }

  // Botões magnéticos em todos os CTAs
  document.querySelectorAll('.btn-default').forEach(function (button) {
    button.addEventListener('mousemove', function (event) {
      const rect = button.getBoundingClientRect();
      const offsetX = event.clientX - rect.left - rect.width / 2;
      const offsetY = event.clientY - rect.top - rect.height / 2;
      button.style.transform = 'translate(' + (offsetX * 0.18).toFixed(1) + 'px, ' + (offsetY * 0.3).toFixed(1) + 'px)';
    });

    button.addEventListener('mouseleave', function () {
      button.style.transform = '';
    });
  });
})();

