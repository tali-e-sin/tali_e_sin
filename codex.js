// --- Модуль Кодексу, Діаграм та Майстерні Кодексу ---

const FALLBACK_DISCIPLINES = [
  { id: 'history', title: 'Історія та Генеалогія', parent_id: 'humanities', schema_fields: [] },
  { id: 'biology', title: 'Біологія та Види', parent_id: 'natural', schema_fields: [] },
  { id: 'geography', title: 'Географія та Астрономія', parent_id: 'natural', schema_fields: [] },
  { id: 'sociology', title: 'Соціологія, Держави та Гільдії', parent_id: 'humanities', schema_fields: [] },
  { id: 'technology', title: 'Технологія та Артефакти', parent_id: 'applied', schema_fields: [] },
  { id: 'mythology', title: 'Міфологія, Релігія та Філософія', parent_id: 'humanities', schema_fields: [] },
  { id: 'physics', title: 'Фізика та Космологія', parent_id: 'natural', schema_fields: [] },
  { id: 'mathematics', title: 'Математика', parent_id: 'formal', schema_fields: [] },
  { id: 'arcana', title: 'Магія та Астральні явища', parent_id: 'applied', schema_fields: [] },
  { id: 'geometry', title: 'Геометрія та Примітиви', parent_id: 'mathematics', schema_fields: [] },
  { id: 'components', title: 'Аналітика та Складені компоненти', parent_id: null, schema_fields: [] },
  { id: 'dramaturgy', title: 'Драматургія та Архетипи сцен', parent_id: null, schema_fields: [] },
];

function getAvailableDisciplines() {
  const fromState = state?.codexDisciplines;
  return (Array.isArray(fromState) && fromState.length) ? fromState : FALLBACK_DISCIPLINES;
}

function getDisciplineById(id) {
  return getAvailableDisciplines().find(d => d.id === id) || null;
}

function getDisciplineTitle(entry) {
  const disc = getDisciplineById(entry?.discipline_id);
  return disc ? disc.title : (entry?.category || 'Загальне');
}

function renderCanonBadge(status) {
  if (status === 'official') {
    return `<span class="badge canon-badge-official" title="Узгоджено Хранителями порталу">🏛️ Канон</span>`;
  }
  if (status === 'pending') {
    return `<span class="badge canon-badge-pending" title="Очікує перевірки адміном">⏳ На узгодженні</span>`;
  }
  return '';
}

function renderSystemPrimitiveBadge(entry) {
  if (!entry?.is_system_primitive) return '';
  return `<span class="badge" style="background:var(--bg-subtle); border:1px solid var(--accent); color:var(--accent);" title="Використовується рушієм побудови графів та сцен сайту">⚙️ Елемент рушія</span>`;
}

function renderEntryAttributes(entry) {
  const attrs = (entry?.attributes && typeof entry.attributes === 'object') ? entry.attributes : {};
  const disc = getDisciplineById(entry?.discipline_id);
  const schemaFields = Array.isArray(disc?.schema_fields) ? disc.schema_fields : [];

  const rows = [];
  const usedKeys = new Set(['tree_comments', 'shape_model', 'linked_story_title']);

  schemaFields.forEach(f => {
    const val = attrs[f.key];
    if (val !== undefined && String(val).trim() !== '') {
      rows.push({ label: f.label, value: String(val) });
      usedKeys.add(f.key);
    }
  });

  Object.entries(attrs).forEach(([k, v]) => {
    if (!usedKeys.has(k) && v !== undefined && String(v).trim() !== '' && typeof v !== 'object') {
      rows.push({ label: k, value: String(v) });
    }
  });

  if (!rows.length) return '';
  return `
    <div class="codex-attrs-grid">
      ${rows.map(r => `
        <div class="codex-attr-item">
          <strong>${escapeHtml(r.label)}</strong>
          <span>${escapeHtml(r.value)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

window.filterCodexByUniverse = (universe) => {
  const searchInput = document.getElementById('globalCodexSearch');
  if (!searchInput) return;
  const clean = String(universe || '').trim().replace(/^#+/, '');
  searchInput.value = searchInput.value.trim().toLowerCase() === clean.toLowerCase() ? '' : clean;
  renderGlobalCodex();
};

window.focusCodexEntry = (entryId) => {
  const entry = (state?.codexEntries || []).find(e => e.id === entryId);
  if (!entry) return;
  switchCodexMode('cards');
  const searchInput = document.getElementById('globalCodexSearch');
  if (searchInput) searchInput.value = entry.title;
  renderGlobalCodex();
};

function switchCodexMode(mode) {
  const isDiagrams = mode === 'diagrams';
  document.getElementById('codexModeCardsBtn')?.classList.toggle('active', !isDiagrams);
  document.getElementById('codexModeDiagramsBtn')?.classList.toggle('active', isDiagrams);
  document.getElementById('codexCardsToolbar')?.classList.toggle('hidden', isDiagrams);
  document.getElementById('globalCodexList')?.classList.toggle('hidden', isDiagrams);
  document.getElementById('codexDiagramsView')?.classList.toggle('hidden', !isDiagrams);

  if (isDiagrams) {
    populateDiagramControls();
    renderCodexDiagram();
  } else {
    renderGlobalCodex();
  }
}

document.getElementById('codexModeCardsBtn')?.addEventListener('click', () => switchCodexMode('cards'));
document.getElementById('codexModeDiagramsBtn')?.addEventListener('click', () => switchCodexMode('diagrams'));
document.getElementById('openWorkshopCodexBtn')?.addEventListener('click', () => {
  navigateTo('write');
  switchWorkshopTab('codex');
});

// --- Стан фільтрів Кодексу та Меню наук ---
let codexFilterState = {
  disciplineId: 'all',
  includeSubdisciplines: true,
  enabledSubIds: null, // null = усі підрозділи активні, або Set із вибраних ID
  canonFilter: 'all',
  discMenuMode: '1d', // '1d' | '2d'
  expandedDiscIds: new Set()
};

function getSubdisciplinesOf(parentId) {
  return getAvailableDisciplines().filter(d => d.parent_id === parentId);
}

window.selectCodexDiscipline = (discId) => {
  codexFilterState.disciplineId = discId;
  populateDiagramControls(); if (!document.getElementById('codexDiagramsView')?.classList.contains('hidden')) renderCodexDiagram();
  if (discId === 'all') {
    codexFilterState.enabledSubIds = null;
  } else {
    const subs = getSubdisciplinesOf(discId);
    codexFilterState.enabledSubIds = new Set(subs.map(s => s.id));
  }
  renderDisciplinesNavMenu();
  renderGlobalCodex();
};

window.toggleExpandDisciplineMenu = (discId) => {
  if (codexFilterState.expandedDiscIds.has(discId)) {
    codexFilterState.expandedDiscIds.delete(discId);
  } else {
    codexFilterState.expandedDiscIds.add(discId);
  }
  renderDisciplinesNavMenu();
};

function renderDisciplinesNavMenu() {
  const area = document.getElementById('codexDisciplinesMenuArea');
  if (!area) return;

  const disciplines = getAvailableDisciplines();
  const entries = state?.codexEntries || [];
  const selectedId = codexFilterState.disciplineId;

  document.getElementById('discMenu1DBtn')?.classList.toggle('active', codexFilterState.discMenuMode === '1d');
  document.getElementById('discMenu2DBtn')?.classList.toggle('active', codexFilterState.discMenuMode === '2d');

  // --- Режим 1D: Розгортаючийся список наук ---
  if (codexFilterState.discMenuMode === '1d') {
    const renderNode1D = (disc) => {
      const children = disciplines.filter(d => d.parent_id === disc.id);
      const hasChildren = children.length > 0;
      const isExpanded = codexFilterState.expandedDiscIds.has(disc.id);
      const isActive = selectedId === disc.id;
      const count = entries.filter(e => e.discipline_id === disc.id).length;

      return `
        <div>
          <div class="disc-menu-row">
            ${hasChildren
              ? `<button type="button" class="disc-expand-btn" onclick="toggleExpandDisciplineMenu('${escapeHtml(disc.id)}')" title="${isExpanded ? 'Згорнути підрозділи' : 'Розгорнути підрозділи'}">${isExpanded ? '▼' : '▶'}</button>`
              : `<span style="width:26px; display:inline-block;"></span>`}
            <button type="button" class="disc-pill-btn ${isActive ? 'active' : ''}" onclick="selectCodexDiscipline('${escapeHtml(disc.id)}')">
              ${escapeHtml(disc.title)} <small style="opacity:0.8;">(${count})</small>
            </button>
          </div>
          ${hasChildren && isExpanded ? `
            <div class="disc-sub-children">
              ${children.map(ch => renderNode1D(ch)).join('')}
            </div>
          ` : ''}
        </div>
      `;
    };

    const roots = disciplines.filter(d => !d.parent_id || !disciplines.some(p => p.id === d.parent_id));
    area.innerHTML = `
      <div class="disc-menu-1d-list">
        <div class="disc-menu-row">
          <span style="width:26px; display:inline-block;"></span>
          <button type="button" class="disc-pill-btn ${selectedId === 'all' ? 'active' : ''}" onclick="selectCodexDiscipline('all')">
            🌐 Усі науки та розділи (${entries.length})
          </button>
        </div>
        ${roots.map(r => renderNode1D(r)).join('')}
      </div>
    `;
    return;
  }

  // --- Режим 2D: Граф-дерево фундаментальних наук (клік фільтрує картки) ---
  const roots = disciplines.filter(d => !d.parent_id || !disciplines.some(p => p.id === d.parent_id));
  const buildDiscTree = (d, depth = 0, branchIdx = null) => {
    const kids = disciplines.filter(c => c.parent_id === d.id);
    return {
      disc: d,
      depth,
      branchIdx,
      children: kids.map((c, idx) => buildDiscTree(c, depth + 1, depth === 0 ? idx : branchIdx))
    };
  };

  const forest = roots.map((r, idx) => buildDiscTree(r, 0, idx));
  const SLOT_W = 195;
  const LVL_H = 118;
  let maxD = 0;

  const measure = (n) => {
    if (n.depth > maxD) maxD = n.depth;
    if (!n.children.length) { n.span = 1; return 1; }
    n.span = n.children.reduce((s, c) => s + measure(c), 0);
    return n.span;
  };
  const totalSpan = forest.reduce((s, r) => s + measure(r), 0);

  const nodes = [];
  const edges = [];
  const layout = (n, left) => {
    n.x = Math.round((left + n.span / 2) * SLOT_W + 25);
    n.y = n.depth * LVL_H + 18;
    nodes.push(n);
    let cur = left;
    n.children.forEach(c => {
      layout(c, cur);
      edges.push({ from: n, to: c });
      cur += c.span;
    });
  };
  let startSlot = 0;
  forest.forEach(r => { layout(r, startSlot); startSlot += r.span; });

  const w = Math.max(600, totalSpan * SLOT_W + 50);
  const h = (maxD + 1) * LVL_H + 20;

  const paths = edges.map(({ from, to }) => {
    const x1 = from.x, y1 = from.y + 52, x2 = to.x, y2 = to.y;
    const midY = Math.round((y1 + y2) / 2);
    const col = BRANCH_PALETTE[(to.branchIdx || 0) % BRANCH_PALETTE.length];
    return `<path d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}" fill="none" stroke="${col}" stroke-width="2.2" />`;
  }).join('');

  const cards = nodes.map(n => {
    const col = BRANCH_PALETTE[(n.branchIdx || 0) % BRANCH_PALETTE.length];
    const isSel = selectedId === n.disc.id;
    const cnt = entries.filter(e => e.discipline_id === n.disc.id).length;
    return `
      <button type="button" class="tree-2d-node" style="left:${n.x}px; top:${n.y}px; border-top:4px solid ${col}; ${isSel ? 'background:var(--accent-soft); border-color:var(--accent);' : ''}"
        onclick="selectCodexDiscipline('${escapeHtml(n.disc.id)}')">
        <strong style="font-size:0.82rem; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(n.disc.title)}</strong>
        <small class="subtitle" style="font-size:0.72rem;">Карток: ${cnt}</small>
      </button>
    `;
  }).join('');

  area.innerHTML = `
    <div style="margin-bottom:0.5rem;">
      <button type="button" class="disc-pill-btn ${selectedId === 'all' ? 'active' : ''}" onclick="selectCodexDiscipline('all')">🌐 Показати всі науки</button>
    </div>
    <div class="tree-2d-viewport">
      <div class="tree-2d-stage" style="width:${w}px; height:${h}px;">
        <svg class="tree-2d-svg" viewBox="0 0 ${w} ${h}">${paths}</svg>
        ${cards}
      </div>
    </div>
  `;
}

document.getElementById('discMenu1DBtn')?.addEventListener('click', () => {
  codexFilterState.discMenuMode = '1d';
  renderDisciplinesNavMenu();
});
document.getElementById('discMenu2DBtn')?.addEventListener('click', () => {
  codexFilterState.discMenuMode = '2d';
  renderDisciplinesNavMenu();
});

window.openAdvancedCodexSearchModal = () => {
  const discId = codexFilterState.disciplineId;
  const disc = discId !== 'all' ? getDisciplineById(discId) : null;
  const subdisciplines = disc ? getSubdisciplinesOf(disc.id) : [];

  openModal(`
    <span class="badge">⚙️ Розширений пошук Кодексу</span>
    <h2 style="margin-top:0.5rem;">Параметри фільтрації</h2>

    <div class="stack-form" style="margin-top:1rem;">
      <label class="subtitle">Статус у порталі</label>
      <select id="advCanonSelect" class="input">
        <option value="all">Усі записи (Канон + Спільнота)</option>
        <option value="official">🏛️ Тільки офіційний Канон</option>
        <option value="community">🪶 Тільки ідеї спільноти</option>
      </select>

      ${disc ? `
        <hr style="border-color:var(--border);" />
        <div>
          <strong>Обрана наука: ${escapeHtml(disc.title)}</strong>
          ${subdisciplines.length ? `
            <label class="subtitle" style="display:flex; align-items:center; gap:0.5rem; margin-top:0.6rem; cursor:pointer;">
              <input type="checkbox" id="advIncludeSubsCheck" ${codexFilterState.includeSubdisciplines ? 'checked' : ''} />
              Показувати також картки підрозділів цієї науки (${subdisciplines.length})
            </label>
            <div id="advSubdisciplinesBox" class="${codexFilterState.includeSubdisciplines ? '' : 'hidden'}" style="margin-top:0.65rem; padding:0.75rem; background:var(--bg-subtle); border-radius:10px; display:flex; flex-direction:column; gap:0.4rem;">
              <small class="subtitle">Оберіть конкретні підрозділи для показу:</small>
              ${subdisciplines.map(sub => {
                const isChecked = !codexFilterState.enabledSubIds || codexFilterState.enabledSubIds.has(sub.id);
                return `
                  <label style="display:flex; align-items:center; gap:0.45rem; font-size:0.88rem; cursor:pointer;">
                    <input type="checkbox" class="adv-sub-check" value="${escapeHtml(sub.id)}" ${isChecked ? 'checked' : ''} />
                    ${escapeHtml(sub.title)}
                  </label>
                `;
              }).join('')}
            </div>
          ` : `<p class="subtitle" style="margin-top:0.35rem;">У цієї науки поки немає підрозділів.</p>`}
        </div>
      ` : `<p class="subtitle">Підказка: оберіть конкретну науку в навігаторі вище, щоб налаштувати фільтр її підрозділів.</p>`}

      <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-top:0.5rem;">
        <button type="button" id="applyAdvCodexSearchBtn" class="btn btn-primary">Застосувати параметри</button>
        <button type="button" class="btn" onclick="closeModal()">Закрити</button>
      </div>
    </div>
  `);

  document.getElementById('advCanonSelect').value = codexFilterState.canonFilter;

  const incCheck = document.getElementById('advIncludeSubsCheck');
  const subsBox = document.getElementById('advSubdisciplinesBox');
  if (incCheck && subsBox) {
    incCheck.onchange = () => subsBox.classList.toggle('hidden', !incCheck.checked);
  }

  document.getElementById('applyAdvCodexSearchBtn').onclick = () => {
    codexFilterState.canonFilter = document.getElementById('advCanonSelect').value;
    if (incCheck) {
      codexFilterState.includeSubdisciplines = incCheck.checked;
      const checkedIds = [...document.querySelectorAll('.adv-sub-check:checked')].map(el => el.value);
      codexFilterState.enabledSubIds = new Set(checkedIds);
    }
    closeModal();
    renderGlobalCodex();
  };
};

document.getElementById('openAdvancedCodexSearchBtn')?.addEventListener('click', openAdvancedCodexSearchModal);
document.getElementById('resetCodexFiltersBtn')?.addEventListener('click', () => {
  codexFilterState.disciplineId = 'all';
  codexFilterState.canonFilter = 'all';
  codexFilterState.includeSubdisciplines = true;
  codexFilterState.enabledSubIds = null;
  const searchEl = document.getElementById('globalCodexSearch');
  if (searchEl) searchEl.value = '';
  renderDisciplinesNavMenu();
  renderGlobalCodex();
});

function populateGlobalDisciplineFilter() {
  renderDisciplinesNavMenu();
}

function renderGlobalCodex() {
  const container = document.getElementById('globalCodexList');
  if (!container || !state) return;

  const user = getCurrentUser();
  const q = (document.getElementById('globalCodexSearch')?.value || '').toLowerCase().replace(/^#+/, '').trim();
  const discFilter = codexFilterState.disciplineId || 'all';
  const canonFilter = codexFilterState.canonFilter || 'all';

  const allowedDisciplineIds = new Set();
  if (discFilter !== 'all') {
    allowedDisciplineIds.add(discFilter);
    if (codexFilterState.includeSubdisciplines) {
      getSubdisciplinesOf(discFilter).forEach(sub => {
        if (!codexFilterState.enabledSubIds || codexFilterState.enabledSubIds.has(sub.id)) {
          allowedDisciplineIds.add(sub.id);
        }
      });
    }
  }

  const hasActiveFilters = discFilter !== 'all' || canonFilter !== 'all' || Boolean(q);
  document.getElementById('resetCodexFiltersBtn')?.classList.toggle('hidden', !hasActiveFilters);
  document.getElementById('advSearchActiveBadge')?.classList.toggle('hidden', canonFilter === 'all' && codexFilterState.includeSubdisciplines);

  const visibleEntries = (state.codexEntries || []).filter(e => {
    const canSee = e.is_shared || (user && (e.author_id === user.id || user.role === 'admin'));
    if (!canSee) return false;
    if (discFilter !== 'all' && !allowedDisciplineIds.has(e.discipline_id)) return false;
    if (canonFilter === 'official' && e.canon_status !== 'official') return false;
    if (canonFilter === 'community' && e.canon_status === 'official') return false;
    if (!q) return true;

    const entryBooks = (state.books || []).filter(b =>
      Array.isArray(b.codex_ids) && b.codex_ids.includes(e.id)
    );
    const matchesBook = entryBooks.some(b => (b.title || '').toLowerCase().includes(q));
    const matchesUniverse = parseUniverseTags(e.universe).some(t => t.toLowerCase().includes(q));

    return (
      (e.title || '').toLowerCase().includes(q) ||
      (e.description || '').toLowerCase().includes(q) ||
      (e.author_name || '').toLowerCase().includes(q) ||
      matchesUniverse ||
      matchesBook
    );
  });

  if (!visibleEntries.length) {
    container.innerHTML = '<p class="subtitle">Записів у Кодексі за цим запитом поки немає.</p>';
    return;
  }

  container.innerHTML = visibleEntries.map(entry => {
    const linkedBooks = (state.books || []).filter(b =>
      Array.isArray(b.codex_ids) && b.codex_ids.includes(entry.id)
    );
    const uniqueBookTitles = deduplicateList(linkedBooks.map(b => (b.title || '').trim()));
    const universeTagsHtml = renderUniverseTags(entry.universe, true);

    const parentEntry = entry.parent_entry_id
      ? (state.codexEntries || []).find(p => p.id === entry.parent_entry_id)
      : null;
    const childVariants = (state.codexEntries || []).filter(c => c.parent_entry_id === entry.id);

    const isOwner = user && entry.author_id === user.id;
    const isAdmin = user && user.role === 'admin';
    const canEdit = isAdmin || (isOwner && entry.canon_status !== 'official');
    const canTip = entry.author_id && (!user || user.id !== entry.author_id);

    return `
      <article class="card" style="${entry.canon_status === 'official' ? 'border-color: var(--accent);' : ''}">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem; flex-wrap:wrap; margin-bottom:0.5rem;">
            <h3 style="margin:0;">${escapeHtml(entry.title)}</h3>
            <div style="display:flex; gap:0.35rem; flex-wrap:wrap; align-items:center;">
            ${renderSystemPrimitiveBadge(entry)}
              ${renderCanonBadge(entry.canon_status)}
              <span class="badge">${escapeHtml(getDisciplineTitle(entry))}</span>
              ${!entry.is_shared ? `<span class="badge">🔒 Приватний</span>` : ''}
            </div>
          </div>

          ${parentEntry ? `
            <div>
              <button type="button" class="lineage-pill" onclick="focusCodexEntry('${parentEntry.id}')">
                🧬 Базується на: <strong>${escapeHtml(parentEntry.title)}</strong>
              </button>
            </div>
          ` : ''}

          ${universeTagsHtml ? `
            <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-bottom:0.65rem;">
              ${universeTagsHtml}
            </div>
          ` : ''}

          ${renderEntryAttributes(entry)}

          ${renderEntryVisualAndStoryBlock(entry)}

          ${entry.description ? `<p style="white-space:pre-line; color:var(--text-main); margin:0.4rem 0 0;">${escapeHtml(entry.description)}</p>` : ''}
          
          ${childVariants.length ? `
            <div style="margin-top:0.65rem; font-size:0.82rem; color:var(--text-muted);">
              🌿 Варіації у світах (${childVariants.length}):
              ${childVariants.map(v => `<button type="button" class="author-link" onclick="focusCodexEntry('${v.id}')">${escapeHtml(v.title)}</button>`).join(', ')}
            </div>
          ` : ''}
        </div>

        <div>
          ${uniqueBookTitles.length ? `
            <div style="display:flex; gap:0.35rem; flex-wrap:wrap; align-items:center; margin-bottom:0.75rem;">
              ${uniqueBookTitles.map(title => `<button type="button" class="universe-tag book-tag" onclick="filterCodexByUniverse('${escapeHtml(title)}')">📚 #${escapeHtml(title)}</button>`).join('')}
            </div>
          ` : ''}
          <div class="meta-row" style="gap:0.4rem; flex-wrap:wrap;">
            <span>✍️ ${renderAuthorLink(entry.author_name || 'Хранитель', entry.author_id || '')}</span>
            <div style="display:flex; gap:0.35rem; flex-wrap:wrap;">
              <button type="button" class="btn" style="padding:0.25rem 0.65rem; font-size:0.8rem;" onclick="openEntryDiagram('${entry.id}')" title="Відкрити діаграми зв'язків">🌳</button>
              <button type="button" class="btn" style="padding:0.25rem 0.65rem; font-size:0.8rem;" onclick="PortalComments.openCommentsModal('codex', '${entry.id}')" title="Коментарі">💬 ${(entry.attributes?.tree_comments || []).length}</button>
              ${isOwner && entry.canon_status === 'community' ? `<button type="button" class="btn" style="padding:0.25rem 0.65rem; font-size:0.8rem;" onclick="proposeEntryCanon('${entry.id}')" title="Подати на узгодження як Канон">🏛️</button>` : ''}
              ${isAdmin && entry.canon_status !== 'official' ? `<button type="button" class="btn btn-primary" style="padding:0.25rem 0.65rem; font-size:0.8rem;" onclick="approveEntryCanon('${entry.id}')" title="Затвердити як Канон">✓ Канон</button>` : ''}
              ${canTip ? `<button type="button" class="btn" style="padding:0.25rem 0.65rem; font-size:0.8rem;" onclick="openTipModal('${escapeHtml(entry.author_id)}', '${escapeHtml(entry.author_name || 'Бард')}', 'Кодекс: ${escapeHtml(entry.title)}')">🎁</button>` : ''}
              ${canEdit ? `<button type="button" class="btn" style="padding:0.25rem 0.65rem; font-size:0.8rem;" onclick="openEditCodexModal('${entry.id}')" title="Редагувати запис">✏️</button>` : ''}
              ${canEdit ? `<button type="button" class="btn btn-danger" style="padding:0.25rem 0.65rem; font-size:0.8rem;" onclick="deleteGlobalCodexEntry('${entry.id}')" title="Видалити запис">✕</button>` : ''}
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

document.getElementById('globalCodexSearch')?.addEventListener('input', renderGlobalCodex);
document.getElementById('globalCodexDiscipline')?.addEventListener('change', renderGlobalCodex);
document.getElementById('globalCodexCanonFilter')?.addEventListener('change', renderGlobalCodex);

window.proposeEntryCanon = async (entryId) => {
  try {
    await TaliesinAPI.setCodexCanonStatus(entryId, 'pending');
    await refresh();
    renderGlobalCodex();
    alert('Заявку на включення до офіційного Канону надіслано Хранителям!');
  } catch (err) {
    alert(err.message);
  }
};

window.approveEntryCanon = async (entryId) => {
  try {
    await TaliesinAPI.setCodexCanonStatus(entryId, 'official');
    await refresh();
    renderGlobalCodex();
    if (typeof renderSchemaArchitect === 'function') renderSchemaArchitect();
  } catch (err) {
    alert(err.message);
  }
};

window.deleteGlobalCodexEntry = async (entryId) => {
  if (!confirm('Видалити цей запис зі спільного Кодексу порталу?')) return;
  try {
    const affectedBooks = (state.books || []).filter(b =>
      Array.isArray(b.codex_ids) && b.codex_ids.includes(entryId)
    );
    for (const b of affectedBooks) {
      await TaliesinAPI.updateBookCodexLinks(b.id, b.codex_ids.filter(id => id !== entryId));
    }
    await TaliesinAPI.deleteCodexEntryById(entryId);
    await refresh();
  } catch (err) {
    alert(err.message);
  }
};

window.openEditCodexModal = (entryId, returnBookId = null) => {
  const entry = (state.codexEntries || []).find(e => e.id === entryId);
  const user = getCurrentUser();
  if (!entry || !user) return;

  const canEdit = user.role === 'admin' || (entry.author_id === user.id && entry.canon_status !== 'official');
  if (!canEdit) return alert('Канонічні записи можуть редагувати лише Хранителі порталу.');

  const disciplines = getAvailableDisciplines();
  const entries = (state.codexEntries || []).filter(e => e.id !== entry.id);
  const isAdmin = user.role === 'admin';

  openModal(`
    <span class="badge">✏️ Редагування запису Кодексу</span>
    <h2 style="margin-top:0.5rem;">${escapeHtml(entry.title)}</h2>

    <form id="editCodexForm" class="stack-form" style="margin-top:1rem;">
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
        <input type="text" id="editCodexTitle" class="input" style="flex:1; min-width:180px;" required />
        <select id="editCodexDiscipline" class="input">
          ${disciplines.map(d => `<option value="${escapeHtml(d.id)}">${d.parent_id ? '↳ ' : ''}${escapeHtml(d.title)}</option>`).join('')}
        </select>
      </div>
      <select id="editCodexParentEntry" class="input">
        <option value="">🧬 Взято за основу (без прототипу)</option>
        ${entries.map(e => `<option value="${e.id}">${escapeHtml(e.title)}</option>`).join('')}
      </select>
      <input type="text" id="editCodexUniverse" class="input" maxlength="120" placeholder="Світи через кому або #..." />
      <div id="editCodexDynamicFields" class="stack-form" style="padding:0.8rem; background:var(--bg-subtle); border-radius:12px;"></div>
      <textarea id="editCodexDesc" class="input textarea" rows="5" maxlength="2000"></textarea>
      <label class="subtitle" style="display:flex; align-items:center; gap:0.45rem; cursor:pointer;">
        <input type="checkbox" id="editCodexShared" />
        Зробити запис відкритим для всіх авторів порталу
      </label>
      ${isAdmin ? `
        <label class="subtitle" style="display:flex; align-items:center; gap:0.45rem; cursor:pointer;">
          <input type="checkbox" id="editCodexSystemPrimitive" />
          ⚙️ Системний елемент побудови сайту (фігура / компонент / архетип)
        </label>
      ` : ''}
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
        <button type="button" class="btn" id="editOpenCoordEditorBtn">
          📐 ${entry.attributes?.shape_model ? 'Редагувати фігуру / координати' : '+ Додати фігуру / координати'}
        </button>
        <button type="submit" class="btn btn-primary">Зберегти зміни</button>
        ${returnBookId
          ? `<button type="button" class="btn" onclick="openBookEditorModal('${returnBookId}')">Скасувати</button>`
          : `<button type="button" class="btn" onclick="closeModal()">Скасувати</button>`}
      </div>
    </form>
  `);

  let pendingEditShapeModel = entry.attributes?.shape_model || null;
  document.getElementById('editOpenCoordEditorBtn').onclick = () => {
    openCoordinateShapeEditor(pendingEditShapeModel, (updatedModel) => {
      pendingEditShapeModel = updatedModel;
      document.getElementById('editOpenCoordEditorBtn').textContent = '✓ Координати фігури оновлено';
    });
  };

  document.getElementById('editCodexTitle').value = entry.title || '';
  document.getElementById('editCodexDiscipline').value = entry.discipline_id || 'mythology';
  document.getElementById('editCodexParentEntry').value = entry.parent_entry_id || '';
  document.getElementById('editCodexUniverse').value = entry.universe || '';
  document.getElementById('editCodexDesc').value = entry.description || '';
  document.getElementById('editCodexShared').checked = Boolean(entry.is_shared);
  if (isAdmin && document.getElementById('editCodexSystemPrimitive')) {
    document.getElementById('editCodexSystemPrimitive').checked = Boolean(entry.is_system_primitive);
  }

  const renderEditDynamic = () => {
    const box = document.getElementById('editCodexDynamicFields');
    const disc = getDisciplineById(document.getElementById('editCodexDiscipline').value);
    const fields = (Array.isArray(disc?.schema_fields) ? disc.schema_fields : []).filter(f => !f.hidden);
    const curAttrs = entry.attributes || {};
    if (!fields.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML = fields.map(f => renderDynamicFieldControl(f, curAttrs[f.key] || '', 'edit-dyn-attr')).join('');
  };

  renderEditDynamic();
  document.getElementById('editCodexDiscipline').onchange = renderEditDynamic;

  document.getElementById('editCodexForm').onsubmit = async (e) => {
    e.preventDefault();
    const cleanUniverse = parseUniverseTags(document.getElementById('editCodexUniverse').value).join(', ');
    const discId = document.getElementById('editCodexDiscipline').value;
    const updatedAttrs = { ...(entry.attributes || {}) };

    if (pendingEditShapeModel) {
      updatedAttrs.shape_model = pendingEditShapeModel;
    }

    document.querySelectorAll('#editCodexDynamicFields .edit-dyn-attr').forEach(el => {
      updatedAttrs[el.dataset.attrKey] = el.value.trim();
    });

    try {
      await TaliesinAPI.updateCodexEntry(entry.id, {
        title: document.getElementById('editCodexTitle').value,
        category: getDisciplineById(discId)?.title || discId,
        disciplineId: discId,
        parentEntryId: document.getElementById('editCodexParentEntry').value || null,
        attributes: updatedAttrs,
        universe: cleanUniverse,
        description: document.getElementById('editCodexDesc').value,
        isShared: document.getElementById('editCodexShared').checked,
        isSystemPrimitive: isAdmin ? Boolean(document.getElementById('editCodexSystemPrimitive')?.checked) : undefined
      });
      await refresh();
      if (returnBookId) {
        openBookEditorModal(returnBookId);
      } else {
        closeModal();
        renderGlobalCodex();
      }
    } catch (err) {
      alert(err.message);
    }
  };
};

// ============================================================================
// 1. БАЗОВИЙ ШАР ДІАГРАМ: СТАН, МУЛЬТИ-ВИБІР, ПРЯМЕ РЕДАГУВАННЯ ТА LOD
// ============================================================================
const CodexDiagramCore = {
  createSession({ nodes = [], edges = [], kind = 'tree', zoom = 1, panX = 0, panY = 0, showAllGenerations = true } = {}) {
    return {
      kind,
      zoom,
      panX,
      panY,
      showAllGenerations,
      selectedIds: new Set(),
      nodes: nodes.map((n, idx) => ({
        ...n,
        id: String(n.id),
        x: Number.isFinite(Number(n.x)) ? Number(n.x) : 80 + (idx % 4) * 190,
        y: Number.isFinite(Number(n.y)) ? Number(n.y) : 80 + Math.floor(idx / 4) * 120,
        generation: Number.isFinite(Number(n.generation)) ? Number(n.generation) : 0,
        importance: Number.isFinite(Number(n.importance)) ? Number(n.importance) : 1
      })),
      edges: edges.map(e => ({ ...e, source: String(e.source), target: String(e.target) }))
    };
  },

  // Повертає вузли з урахуванням показу всіх поколінь і рівня деталізації (LOD)
  getVisibleNodes(session) {
    const z = session.zoom || 1;
    return session.nodes.filter(node => {
      // Якщо вимкнено "усі покоління" і задано ліміт глибини — обмежуємо, інакше показуємо всі
      if (!session.showAllGenerations && Number.isFinite(session.maxGeneration) && node.generation > session.maxGeneration) {
        return false;
      }
      // LOD: дрібні/другорядні елементи при сильному зменшенні ховаємо, щоб не створювати шуму
      const imp = node.importance || 1;
      if (z < 0.45 && imp < 2) return false;
      if (z < 0.7 && imp < 1) return false;
      return true;
    });
  },

  // Чи показувати детальні підписи та службові бейджі при поточному масштабі
  shouldShowDetails(session) {
    return (session.zoom || 1) >= 0.65;
  },

  toggleSelectNode(session, nodeId, additive = false) {
    const id = String(nodeId);
    if (!additive) {
      session.selectedIds.clear();
      session.selectedIds.add(id);
      return;
    }
    if (session.selectedIds.has(id)) {
      session.selectedIds.delete(id);
    } else {
      session.selectedIds.add(id);
    }
  },

  selectNodes(session, ids = [], additive = false) {
    if (!additive) session.selectedIds.clear();
    ids.forEach(id => session.selectedIds.add(String(id)));
  },

  clearSelection(session) {
    session.selectedIds.clear();
  },

  // Пряме переміщення одного або одразу кількох виділених вузлів
  moveSelection(session, anchorNodeId, targetX, targetY) {
    const anchor = session.nodes.find(n => n.id === String(anchorNodeId));
    if (!anchor) return;

    const dx = targetX - anchor.x;
    const dy = targetY - anchor.y;
    const movingIds = session.selectedIds.has(anchor.id) && session.selectedIds.size > 0
      ? session.selectedIds
      : new Set([anchor.id]);

    session.nodes.forEach(node => {
      if (movingIds.has(node.id)) {
        node.x = Math.round(node.x + dx);
        node.y = Math.round(node.y + dy);
      }
    });
  },

  // Збереження оновлених координат прямо в записи Кодексу
  async persistPositions(session, onAfterSave) {
    const byId = new Map(session.nodes.map(n => [n.id, n]));
    const entries = state?.codexEntries || [];

    for (const entry of entries) {
      const updatedNode = byId.get(String(entry.id));
      if (!updatedNode) continue;

      const prevAttrs = (entry.attributes && typeof entry.attributes === 'object') ? entry.attributes : {};
      const nextAttrs = {
        ...prevAttrs,
        diagram_x: updatedNode.x,
        diagram_y: updatedNode.y
      };

      const changed = prevAttrs.diagram_x !== nextAttrs.diagram_x || prevAttrs.diagram_y !== nextAttrs.diagram_y;
      if (changed && typeof TaliesinAPI?.updateCodexEntry === 'function') {
        await TaliesinAPI.updateCodexEntry(entry.id, {
          title: entry.title,
          category: entry.category,
          disciplineId: entry.discipline_id,
          parentEntryId: entry.parent_entry_id,
          attributes: nextAttrs,
          universe: entry.universe,
          description: entry.description,
          isShared: entry.is_shared,
          visualStyle: entry.visual_style,
          isSystemPrimitive: entry.is_system_primitive
        });
      }
    }

    if (typeof onAfterSave === 'function') {
      await onAfterSave();
    }
  }
};

// ============================================================================
// 2. ШАР ПОКАЗУ ТА ПЕРЕТВОРЕНЬ ДІАГРАМ (ЛЕГКО РОЗШИРЮЄТЬСЯ НОВИМИ ВИДАМИ)
// ============================================================================
const CodexDiagramPresenter = {
  renderers: new Map(),

  registerKind(kind, rendererFn) {
    this.renderers.set(kind, rendererFn);
  },

  // Автоматичне розкладання всіх поколінь з урахуванням глибини (щоб нічого не накладалося)
  layoutAllGenerations(session, { colGap = 230, rowGap = 135, startX = 70, startY = 70 } = {}) {
    const byGen = new Map();
    session.nodes.forEach(n => {
      const g = Number.isFinite(Number(n.generation)) ? Number(n.generation) : 0;
      if (!byGen.has(g)) byGen.set(g, []);
      byGen.get(g).push(n);
    });

    const sortedGens = [...byGen.keys()].sort((a, b) => a - b);
    sortedGens.forEach((gen, genIdx) => {
      const group = byGen.get(gen);
      group.forEach((node, itemIdx) => {
        node.x = startX + itemIdx * colGap;
        node.y = startY + genIdx * rowGap;
      });
    });
  },

  // Підгонка масштабу так, щоб усі вузли помістилися у контейнер (кнопка ⛶)
  fitToViewport(session, containerWidth = 900, containerHeight = 520, padding = 80) {
    if (!session.nodes.length) {
      session.zoom = 1;
      session.panX = 0;
      session.panY = 0;
      return;
    }
    const xs = session.nodes.map(n => n.x);
    const ys = session.nodes.map(n => n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs) + 180;
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys) + 90;

    const spanW = Math.max(120, maxX - minX);
    const spanH = Math.max(120, maxY - minY);
    const scaleX = (containerWidth - padding) / spanW;
    const scaleY = (containerHeight - padding) / spanH;

    session.zoom = Math.max(0.3, Math.min(1.5, Number(Math.min(scaleX, scaleY).toFixed(2))));
    session.panX = Math.round(padding / 2 - minX * session.zoom);
    session.panY = Math.round(padding / 2 - minY * session.zoom);
  },

  renderToolbarHtml(session, containerId) {
    const selCount = session.selectedIds.size;
    const kinds = [...this.renderers.keys()];

    return `
      <div class="codex-diagram-toolbar" style="display:flex; flex-wrap:wrap; gap:0.45rem; align-items:center; justify-content:space-between; margin-bottom:0.75rem; padding:0.55rem 0.75rem; border-radius:12px; background:var(--bg-subtle); border:1px solid var(--border);">
        <div style="display:flex; flex-wrap:wrap; gap:0.4rem; align-items:center;">
          <label style="font-size:0.8rem; display:flex; align-items:center; gap:0.35rem;">
            <span>Вид:</span>
            <select class="input" style="padding:0.25rem 0.5rem; font-size:0.82rem;" onchange="CodexDiagramController.switchKind('${containerId}', this.value)">
              ${kinds.map(k => `<option value="${k}" ${session.kind === k ? 'selected' : ''}>${escapeHtml(k)}</option>`).join('')}
            </select>
          </label>

          <button type="button" class="btn ${session.showAllGenerations ? 'btn-primary' : ''}" style="padding:0.25rem 0.6rem; font-size:0.78rem;" onclick="CodexDiagramController.toggleAllGenerations('${containerId}')">
            ${session.showAllGenerations ? '✓ Усі покоління' : 'Покоління: фільтр'}
          </button>

          <button type="button" class="btn" style="padding:0.25rem 0.6rem; font-size:0.78rem;" onclick="CodexDiagramController.autoLayout('${containerId}')">
            ↕ Розкласти шари
          </button>

          <span class="badge">Обрано: ${selCount}</span>
          ${selCount > 0 ? `<button type="button" class="btn" style="padding:0.2rem 0.5rem; font-size:0.76rem;" onclick="CodexDiagramController.clearSelection('${containerId}')">Зняти вибір</button>` : ''}
        </div>

        <div style="display:flex; flex-wrap:wrap; gap:0.35rem; align-items:center;">
          <button type="button" class="btn" style="padding:0.22rem 0.55rem; font-size:0.78rem;" onclick="CodexDiagramController.adjustZoom('${containerId}', -0.15)">−</button>
          <span class="badge">${Math.round((session.zoom || 1) * 100)}%</span>
          <button type="button" class="btn" style="padding:0.22rem 0.55rem; font-size:0.78rem;" onclick="CodexDiagramController.adjustZoom('${containerId}', 0.15)">+</button>
          <button type="button" class="btn" style="padding:0.22rem 0.55rem; font-size:0.78rem;" onclick="CodexDiagramController.fit('${containerId}')" title="Вписати у вікно">⛶</button>
          <button type="button" class="btn btn-primary" style="padding:0.25rem 0.65rem; font-size:0.78rem;" onclick="CodexDiagramController.savePositions('${containerId}')">💾 Зберегти позиції</button>
        </div>
      </div>
    `;
  },

  render(containerId, session) {
    const host = document.getElementById(containerId);
    if (!host) return;

    const renderer = this.renderers.get(session.kind) || this.renderers.values().next().value;
    const bodyHtml = typeof renderer === 'function' ? renderer(session, containerId) : '';

    host.innerHTML = `
      ${this.renderToolbarHtml(session, containerId)}
      <div class="codex-diagram-stage" style="position:relative; min-height:460px; overflow:auto; border:1px solid var(--border); border-radius:14px; background:var(--bg-surface);">
        ${bodyHtml}
      </div>
    `;
  }
};

// ============================================================================
// 3. ЄДИНИЙ КОНТРОЛЕР ПРЯМОГО РЕДАГУВАННЯ ТА ПЕРЕКЛЮЧЕННЯ ДІАГРАМ
// ============================================================================
const CodexDiagramController = {
  sessions: new Map(),
  dragState: null,

  mount(containerId, { nodes, edges, kind = 'tree' }) {
    const session = CodexDiagramCore.createSession({ nodes, edges, kind, showAllGenerations: true });
    CodexDiagramPresenter.layoutAllGenerations(session);
    this.sessions.set(containerId, session);
    CodexDiagramPresenter.render(containerId, session);
    this.bindEvents(containerId);
    return session;
  },

  switchKind(containerId, nextKind) {
    const session = this.sessions.get(containerId);
    if (!session) return;
    session.kind = nextKind;
    if (nextKind === 'tree') {
      CodexDiagramPresenter.layoutAllGenerations(session);
    }
    CodexDiagramPresenter.render(containerId, session);
  },

  toggleAllGenerations(containerId) {
    const session = this.sessions.get(containerId);
    if (!session) return;
    session.showAllGenerations = !session.showAllGenerations;
    CodexDiagramPresenter.render(containerId, session);
  },

  autoLayout(containerId) {
    const session = this.sessions.get(containerId);
    if (!session) return;
    CodexDiagramPresenter.layoutAllGenerations(session);
    CodexDiagramPresenter.render(containerId, session);
  },

  adjustZoom(containerId, delta) {
    const session = this.sessions.get(containerId);
    if (!session) return;
    session.zoom = Math.max(0.3, Math.min(2.2, Number(((session.zoom || 1) + delta).toFixed(2))));
    CodexDiagramPresenter.render(containerId, session);
  },

  fit(containerId) {
    const session = this.sessions.get(containerId);
    const host = document.getElementById(containerId);
    if (!session || !host) return;
    CodexDiagramPresenter.fitToViewport(session, host.clientWidth || 900, 480);
    CodexDiagramPresenter.render(containerId, session);
  },

  clearSelection(containerId) {
    const session = this.sessions.get(containerId);
    if (!session) return;
    CodexDiagramCore.clearSelection(session);
    CodexDiagramPresenter.render(containerId, session);
  },

  async savePositions(containerId) {
    const session = this.sessions.get(containerId);
    if (!session) return;
    await CodexDiagramCore.persistPositions(session, async () => {
      if (typeof refresh === 'function') await refresh();
    });
    CodexDiagramPresenter.render(containerId, session);
  },

  bindEvents(containerId) {
    const host = document.getElementById(containerId);
    if (!host || host.dataset.diagramBound === '1') return;
    host.dataset.diagramBound = '1';

    host.addEventListener('mousedown', (e) => {
      const nodeEl = e.target.closest('[data-diagram-node-id]');
      if (!nodeEl) return;
      const session = this.sessions.get(containerId);
      if (!session) return;

      const nodeId = nodeEl.getAttribute('data-diagram-node-id');
      const additive = e.shiftKey || e.metaKey || e.ctrlKey;
      CodexDiagramCore.toggleSelectNode(session, nodeId, additive);

      const node = session.nodes.find(n => n.id === String(nodeId));
      if (node) {
        this.dragState = {
          containerId,
          nodeId: node.id,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origX: node.x,
          origY: node.y
        };
      }
      CodexDiagramPresenter.render(containerId, session);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.dragState) return;
      const session = this.sessions.get(this.dragState.containerId);
      if (!session) return;

      const z = session.zoom || 1;
      const dx = (e.clientX - this.dragState.startClientX) / z;
      const dy = (e.clientY - this.dragState.startClientY) / z;
      CodexDiagramCore.moveSelection(session, this.dragState.nodeId, this.dragState.origX + dx, this.dragState.origY + dy);
      CodexDiagramPresenter.render(this.dragState.containerId, session);
    });

    window.addEventListener('mouseup', () => {
      this.dragState = null;
    });
  }
};

// Дерево поколінь / ієрархія
CodexDiagramPresenter.registerKind('tree', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const visibleSet = new Set(visibleNodes.map(n => n.id));
  const posMap = new Map(visibleNodes.map(n => [n.id, n]));
  const showDetails = CodexDiagramCore.shouldShowDetails(session);

  const lines = session.edges
    .filter(e => visibleSet.has(e.source) && visibleSet.has(e.target))
    .map(e => {
      const a = posMap.get(e.source);
      const b = posMap.get(e.target);
      return `<line x1="${a.x + 80}" y1="${a.y + 26}" x2="${b.x + 80}" y2="${b.y + 26}" stroke="var(--accent)" stroke-width="2" opacity="0.7" />`;
    }).join('');

  const cards = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; width:170px; padding:0.55rem 0.7rem; border-radius:12px; cursor:grab; user-select:none;
                  background:var(--bg-subtle); border:2px solid ${isSel ? 'var(--accent)' : 'var(--border)'}; box-shadow:${isSel ? '0 0 0 3px rgba(197,150,44,0.22)' : 'none'};">
        <div style="font-weight:700; font-size:0.86rem;">${escapeHtml(n.title || n.id)}</div>
        ${showDetails ? `<div style="font-size:0.74rem; opacity:0.8; margin-top:0.2rem;">Покоління ${n.generation} · (${n.x}, ${n.y})</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:1800px; height:1200px; transform:translate(${session.panX}px, ${session.panY}px) scale(${session.zoom}); transform-origin:0 0;">
      <svg width="1800" height="1200" style="position:absolute; inset:0; pointer-events:none;">${lines}</svg>
      ${cards}
    </div>
  `;
});

// 2D-граф зв'язків (той самий рушій редагування і мультиселекту)
CodexDiagramPresenter.registerKind('graph2d', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const visibleSet = new Set(visibleNodes.map(n => n.id));
  const posMap = new Map(visibleNodes.map(n => [n.id, n]));
  const showDetails = CodexDiagramCore.shouldShowDetails(session);

  const lines = session.edges
    .filter(e => visibleSet.has(e.source) && visibleSet.has(e.target))
    .map(e => {
      const a = posMap.get(e.source);
      const b = posMap.get(e.target);
      return `<line x1="${a.x + 24}" y1="${a.y + 24}" x2="${b.x + 24}" y2="${b.y + 24}" stroke="#4a7c9b" stroke-width="2" stroke-dasharray="4 3" />`;
    }).join('');

  const nodesHtml = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; min-width:48px; padding:0.45rem 0.65rem; border-radius:999px; cursor:grab; user-select:none; text-align:center;
                  background:${isSel ? 'var(--accent)' : 'var(--bg-subtle)'}; color:${isSel ? '#fff' : 'inherit'}; border:2px solid var(--accent);">
        <strong style="font-size:0.82rem;">${escapeHtml(n.title || n.id)}</strong>
        ${showDetails ? `<div style="font-size:0.7rem; opacity:0.85;">G${n.generation}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:1800px; height:1200px; transform:translate(${session.panX}px, ${session.panY}px) scale(${session.zoom}); transform-origin:0 0;">
      <svg width="1800" height="1200" style="position:absolute; inset:0; pointer-events:none;">${lines}</svg>
      ${nodesHtml}
    </div>
  `;
});

// Сюжетна проєкція (осі / сцени / покоління подій)
CodexDiagramPresenter.registerKind('story_split', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const showDetails = CodexDiagramCore.shouldShowDetails(session);

  const items = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; width:195px; padding:0.6rem 0.75rem; border-left:4px solid ${isSel ? '#d97706' : 'var(--accent)'}; border-radius:8px; cursor:grab; user-select:none;
                  background:var(--bg-subtle); border-top:1px solid var(--border); border-right:1px solid var(--border); border-bottom:1px solid var(--border);">
        <div style="font-size:0.72rem; text-transform:uppercase; opacity:0.75;">Шар / Покоління ${n.generation}</div>
        <div style="font-weight:700; font-size:0.86rem; margin-top:0.15rem;">${escapeHtml(n.title || n.id)}</div>
        ${showDetails && n.category ? `<div style="font-size:0.75rem; margin-top:0.2rem;">${escapeHtml(n.category)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:1800px; height:1200px; transform:translate(${session.panX}px, ${session.panY}px) scale(${session.zoom}); transform-origin:0 0;">
      ${items}
    </div>
  `;
});

// --- Майстерня: Перемикач 1D Форми / 2D Візуальний редактор дерева ---
let wsCodexEditorMode = '1d';

function switchWorkshopCodexMode(mode) {
  wsCodexEditorMode = mode;
  document.getElementById('wsCodexMode1DBtn')?.classList.toggle('active', mode === '1d');
  document.getElementById('wsCodexMode2DBtn')?.classList.toggle('active', mode === '2d');
  document.getElementById('wsCodex1DFormsWrap')?.classList.toggle('hidden', mode !== '1d');
  document.getElementById('wsCodex2DEditorWrap')?.classList.toggle('hidden', mode !== '2d');

  if (mode === '2d') {
    renderWorkshop2DEditor();
  }
}

document.getElementById('wsCodexMode1DBtn')?.addEventListener('click', () => switchWorkshopCodexMode('1d'));
document.getElementById('wsCodexMode2DBtn')?.addEventListener('click', () => switchWorkshopCodexMode('2d'));
document.getElementById('ws2DRootSelect')?.addEventListener('change', renderWorkshop2DEditor);

function renderWorkshop2DEditor() {
  const select = document.getElementById('ws2DRootSelect');
  const canvas = document.getElementById('ws2DCanvasArea');
  if (!select || !canvas || !state) return;

  const entries = state.codexEntries || [];
  const prev = select.value;
  select.innerHTML = `<option value="">-- Оберіть корінь дерева для редагування --</option>` +
    entries.map(e => `<option value="${e.id}">${e.canon_status === 'official' ? '🏛️ ' : '🪶 '}${escapeHtml(e.title)} (${escapeHtml(getDisciplineTitle(e))})</option>`).join('');
  if (prev && entries.some(e => e.id === prev)) select.value = prev;

  if (!select.value) {
    canvas.innerHTML = '<p class="subtitle">Оберіть кореневу сутність вище, щоб редагувати дерево прямо на схемі.</p>';
    return;
  }

  buildInteractiveTreeHtml({
    canvas,
    rootIds: [select.value],
    isEditable: true
  });
}

// 1. Кнопка "+" на вузлі: додати нащадка прямо з 2D-дерева
window.openNode2DAddChildModal = (parentId) => {
  const parent = (state.codexEntries || []).find(e => e.id === parentId);
  if (!parent) return;

  openModal(`
    <span class="badge">+ Новий нащадок у дереві</span>
    <h2 style="margin-top:0.5rem;">Батько / Предок: ${escapeHtml(parent.title)}</h2>
    <form id="node2DAddChildForm" class="stack-form" style="margin-top:1rem;">
      <input type="text" id="n2dChildTitle" class="input" placeholder="Назва нової сутності (нащадка)" required />
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
        <input type="text" id="n2dChildRole" class="input" style="flex:1;" placeholder="Роль зв'язку (напр. Син, Учень, Підвид)" />
        <input type="text" id="n2dChildYear" class="input" style="width:140px;" placeholder="Рік / Епоха (напр. 892)" />
      </div>
      <textarea id="n2dChildDesc" class="input textarea" rows="3" placeholder="Короткий опис сутності (необов'язково) ..."></textarea>
      <button type="submit" class="btn btn-primary">Створити та приєднати до дерева</button>
    </form>
  `);

  document.getElementById('node2DAddChildForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const created = await TaliesinAPI.createCodexEntry({
        title: document.getElementById('n2dChildTitle').value,
        category: getDisciplineTitle(parent),
        disciplineId: parent.discipline_id || 'history',
        universe: parent.universe || '',
        description: document.getElementById('n2dChildDesc').value,
        isShared: true
      });
      await TaliesinAPI.createCodexRelation({
        sourceId: parent.id,
        targetId: created.id,
        diagramType: 'tree',
        roleLabel: document.getElementById('n2dChildRole').value,
        periodLabel: document.getElementById('n2dChildYear').value,
        sortOrder: (state.codexRelations || []).length + 1
      });
      closeModal();
      await refresh();
      renderWorkshop2DEditor();
    } catch (err) {
      alert(err.message);
    }
  };
};

// 2. Кнопка "✏️" на вузлі: колір, шрифт, додавання/видалення/редагування батьківських зв'язків
window.openNode2DEditModal = (entryId) => {
  const entry = (state.codexEntries || []).find(e => e.id === entryId);
  if (!entry) return;

  const entries = (state.codexEntries || []).filter(e => e.id !== entry.id);
  const incomingRels = (state.codexRelations || []).filter(r => r.target_id === entry.id && r.diagram_type === 'tree');
  const curColor = entry.visual_style?.color || '#c5962c';
  const hasCustomColor = Boolean(entry.visual_style?.color);
  const curFont = entry.visual_style?.font || 'default';

  openModal(`
    <span class="badge">✏️ Налаштування вузла графа</span>
    <h2 style="margin-top:0.5rem;">${escapeHtml(entry.title)}</h2>

    <form id="node2DStyleForm" class="stack-form" style="margin-top:0.8rem;">
      <label class="subtitle">Назва вузла</label>
      <input type="text" id="n2dEditTitle" class="input" required />

      <div style="display:flex; gap:0.75rem; flex-wrap:wrap; align-items:center;">
        <div>
          <label class="subtitle" style="display:block; font-size:0.8rem;">Колір картки</label>
          <div style="display:flex; gap:0.4rem; align-items:center; margin-top:0.25rem;">
            <input type="color" id="n2dEditColor" value="${escapeHtml(curColor)}" style="width:42px; height:34px; border:none; background:none; cursor:pointer;" />
            <label style="font-size:0.82rem; display:flex; align-items:center; gap:0.3rem; cursor:pointer;">
              <input type="checkbox" id="n2dUseCustomColor" ${hasCustomColor ? 'checked' : ''} /> Власний колір
            </label>
          </div>
        </div>

        <div style="flex:1; min-width:170px;">
          <label class="subtitle" style="display:block; font-size:0.8rem;">Шрифт вузла</label>
          <select id="n2dEditFont" class="input" style="margin-top:0.25rem;">
            <option value="default">Стандартний (Sans)</option>
            <option value="serif">Книжковий (Serif)</option>
            <option value="mono">Технічний (Monospace)</option>
            <option value="display">Акцентний (Display)</option>
          </select>
        </div>
      </div>

      <button type="submit" class="btn btn-primary">Зберегти вигляд вузла</button>
    </form>

    <hr style="margin:1.2rem 0; border-color:var(--border);" />
    <h4>🧬 Батьківські прив'язки (${incomingRels.length})</h4>
    <div style="margin:0.5rem 0 0.9rem;">
      ${incomingRels.length
        ? incomingRels.map(r => {
            const p = entries.find(x => x.id === r.source_id);
            return `
              <div class="chapter-item" style="flex-wrap:wrap;">
                <span><strong>${escapeHtml(p?.title || '?')}</strong> → ${escapeHtml(entry.title)} ${r.role_label ? `<small class="subtitle">(${escapeHtml(r.role_label)})</small>` : ''}</span>
                <div style="display:flex; gap:0.3rem;">
                  <button type="button" class="btn" style="padding:0.15rem 0.5rem; font-size:0.78rem;" onclick="editParentLinkRole('${r.id}', '${entry.id}')">✏️</button>
                  <button type="button" class="btn btn-danger" style="padding:0.15rem 0.5rem; font-size:0.78rem;" onclick="removeParentLink('${r.id}', '${entry.id}')">✕</button>
                </div>
              </div>
            `;
          }).join('')
        : '<small class="subtitle">Немає вхідних батьківських зв’язків (кореневий вузол).</small>'}
    </div>

    <form id="node2DAddParentForm" class="stack-form">
      <strong style="font-size:0.86rem;">+ Прив'язати до ще одного батька / предка</strong>
      <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
        <select id="n2dExtraParentSelect" class="input" style="flex:1;">
          <option value="">-- Оберіть іншого батька --</option>
          ${entries.map(e => `<option value="${e.id}">${escapeHtml(e.title)}</option>`).join('')}
        </select>
        <input type="text" id="n2dExtraParentRole" class="input" style="width:150px;" placeholder="Роль (напр. Мати)" />
      </div>
      <button type="submit" class="btn">Додати прив'язку</button>
    </form>
  `);

  document.getElementById('n2dEditTitle').value = entry.title || '';
  document.getElementById('n2dEditFont').value = curFont;

  document.getElementById('node2DStyleForm').onsubmit = async (e) => {
    e.preventDefault();
    const useColor = document.getElementById('n2dUseCustomColor').checked;
    const visualStyle = {
      color: useColor ? document.getElementById('n2dEditColor').value : '',
      font: document.getElementById('n2dEditFont').value
    };
    try {
      await TaliesinAPI.updateCodexEntry(entry.id, {
        title: document.getElementById('n2dEditTitle').value,
        category: entry.category,
        disciplineId: entry.discipline_id,
        parentEntryId: entry.parent_entry_id,
        attributes: entry.attributes,
        universe: entry.universe,
        description: entry.description,
        isShared: entry.is_shared,
        visualStyle
      });
      closeModal();
      await refresh();
      renderWorkshop2DEditor();
    } catch (err) {
      alert(err.message);
    }
  };

  document.getElementById('node2DAddParentForm').onsubmit = async (e) => {
    e.preventDefault();
    const parentId = document.getElementById('n2dExtraParentSelect').value;
    if (!parentId) return;
    try {
      await TaliesinAPI.createCodexRelation({
        sourceId: parentId,
        targetId: entry.id,
        diagramType: 'tree',
        roleLabel: document.getElementById('n2dExtraParentRole').value,
        sortOrder: (state.codexRelations || []).length + 1
      });
      await refresh();
      openNode2DEditModal(entry.id);
      renderWorkshop2DEditor();
    } catch (err) {
      alert(err.message);
    }
  };
};

window.editParentLinkRole = async (relId, entryId) => {
  const rel = (state.codexRelations || []).find(r => r.id === relId);
  if (!rel) return;
  const nextRole = prompt('Нова роль зв’язку:', rel.role_label || '');
  if (nextRole === null) return;
  try {
    await TaliesinAPI.deleteCodexRelation(relId);
    await TaliesinAPI.createCodexRelation({
      sourceId: rel.source_id,
      targetId: rel.target_id,
      diagramType: rel.diagram_type,
      roleLabel: nextRole,
      tierLevel: rel.tier_level,
      periodLabel: rel.period_label,
      sortOrder: rel.sort_order
    });
    await refresh();
    openNode2DEditModal(entryId);
    renderWorkshop2DEditor();
  } catch (err) {
    alert(err.message);
  }
};

window.removeParentLink = async (relId, entryId) => {
  if (!confirm('Видалити цю батьківську прив’язку?')) return;
  try {
    await TaliesinAPI.deleteCodexRelation(relId);
    await refresh();
    openNode2DEditModal(entryId);
    renderWorkshop2DEditor();
  } catch (err) {
    alert(err.message);
  }
};

// 3. Кнопка "✕" на вузлі: видалення сутності з дерева/Кодексу
window.deleteNodeFrom2DEditor = async (entryId) => {
  const entry = (state.codexEntries || []).find(e => e.id === entryId);
  if (!entry) return;
  if (!confirm(`Видалити сутність «${entry.title}» та всі її зв'язки з Кодексу назавжди?`)) return;
  try {
    await TaliesinAPI.deleteCodexEntryById(entryId);
    await refresh();
    renderWorkshop2DEditor();
  } catch (err) {
    alert(err.message);
  }
};

// --- Майстерня: вкладка Кодексу та зв'язків ---
function renderDynamicFieldControl(f, value = '', extraClass = 'ws-dynamic-attr') {
  const key = escapeHtml(f.key);
  const label = escapeHtml(f.label);
  const val = escapeHtml(value);
  const type = f.type || 'text';

  if (type === 'textarea') {
    return `<textarea class="input textarea ${extraClass}" data-attr-key="${key}" rows="2" placeholder="${label}">${val}</textarea>`;
  }
  if (type === 'number') {
    return `
      <div>
        <small class="subtitle" style="display:block; margin-bottom:0.2rem;">🔢 ${label}</small>
        <input type="number" step="any" class="input ${extraClass}" data-attr-key="${key}" placeholder="${label}" value="${val}" />
      </div>`;
  }
  
  if (type === 'date') {
    return `
      <div>
        <small class="subtitle" style="display:block; margin-bottom:0.2rem;">📅 ${label}</small>
        <input type="text" class="input ${extraClass}" data-attr-key="${key}" placeholder="Напр., -350, 300 до н.е., 865 або 14.05.1024" value="${val}" />
      </div>`;
  }
  
  if (type === 'unicode') {
    return `
      <div>
        <small class="subtitle" style="display:block; margin-bottom:0.2rem;">🔣 ${label} (Символ / Емодзі / Руна)</small>
        <input type="text" maxlength="16" class="input ${extraClass}" data-attr-key="${key}" placeholder="Напр. ⚔️, 🜂, ᚠ, ★" value="${val}" style="font-size:1.15rem;" />
      </div>`;
  }
  return `<input type="text" class="input ${extraClass}" data-attr-key="${key}" placeholder="${label}" value="${val}" />`;
}

function renderWorkshopDynamicFields() {
  const container = document.getElementById('wsCodexDynamicFields');
  const discId = document.getElementById('wsCodexDiscipline')?.value;
  if (!container) return;

  const disc = getDisciplineById(discId);
  const fields = (Array.isArray(disc?.schema_fields) ? disc.schema_fields : []).filter(f => !f.hidden);

  if (!fields.length) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  container.classList.remove('hidden');
  container.innerHTML = `
    <strong style="font-size:0.86rem; color:var(--accent);">📐 Параметри науки «${escapeHtml(disc.title)}»</strong>
    ${fields.map(f => renderDynamicFieldControl(f, '', 'ws-dynamic-attr')).join('')}
  `;
}

function initWorkshopCodex() {
  const discSelect = document.getElementById('wsCodexDiscipline');
  const parentSelect = document.getElementById('wsCodexParentEntry');
  const srcSelect = document.getElementById('wsRelSource');
  const tgtSelect = document.getElementById('wsRelTarget');

  const disciplines = getAvailableDisciplines();
  const entries = state?.codexEntries || [];

  if (discSelect) {
    const prevDisc = discSelect.value;
    discSelect.innerHTML = disciplines.map(d =>
      `<option value="${escapeHtml(d.id)}">${d.parent_id ? '↳ ' : ''}${escapeHtml(d.title)}</option>`
    ).join('');
    discSelect.value = (prevDisc && disciplines.some(d => d.id === prevDisc))
      ? prevDisc
      : disciplines[0].id;
    renderWorkshopDynamicFields();
  }

  const entryOptionsHtml = entries.map(e =>
    `<option value="${e.id}">${e.canon_status === 'official' ? '🏛️ ' : '🪶 '}${escapeHtml(e.title)} (${escapeHtml(getDisciplineTitle(e))})</option>`
  ).join('');

  if (parentSelect) {
    parentSelect.innerHTML = `<option value="">🧬 Взято за основу (необов'язково)</option>` + entryOptionsHtml;
  }
  if (srcSelect) {
    srcSelect.innerHTML = `<option value="">-- Сутність А (Предок / Гільдія / Артефакт) --</option>` + entryOptionsHtml;
  }
  if (tgtSelect) {
    tgtSelect.innerHTML = `<option value="">-- Сутність Б (Нащадок / Учасник / Власник) --</option>` + entryOptionsHtml;
  }

  if (wsCodexEditorMode === '2d') renderWorkshop2DEditor();

  renderWorkshopRelationsList();
}

document.getElementById('wsCodexDiscipline')?.addEventListener('change', renderWorkshopDynamicFields);

document.getElementById('workshopCodexForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!getCurrentUser()) return openAuthModal();

  const attributes = {};
  document.querySelectorAll('#wsCodexDynamicFields .ws-dynamic-attr').forEach(el => {
    const k = el.dataset.attrKey;
    const v = el.value.trim();
    if (k && v) attributes[k] = v;
  });

  if (wsDraftShapeModel) {
  attributes.shape_model = wsDraftShapeModel;
}

  const cleanUniverse = parseUniverseTags(document.getElementById('wsCodexUniverse').value).join(', ');
  const disciplineId = document.getElementById('wsCodexDiscipline').value;

  try {
    await TaliesinAPI.createCodexEntry({
      title: document.getElementById('wsCodexTitle').value,
      category: getDisciplineById(disciplineId)?.title || disciplineId,
      disciplineId,
      parentEntryId: document.getElementById('wsCodexParentEntry').value || null,
      canonStatus: document.getElementById('wsCodexCanonStatus').value,
      attributes,
      universe: cleanUniverse,
      description: document.getElementById('wsCodexDesc').value,
      isShared: document.getElementById('wsCodexShared').checked,
      isSystemPrimitive: Boolean(document.getElementById('wsCodexSystemPrimitive')?.checked)
    });
    e.target.reset();
    wsDraftShapeModel = null;
    await refresh();
    initWorkshopCodex();
    alert('Картку успішно додано до Кодексу!');
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('workshopRelationForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!getCurrentUser()) return openAuthModal();

  try {
    await TaliesinAPI.createCodexRelation({
      sourceId: document.getElementById('wsRelSource').value,
      targetId: document.getElementById('wsRelTarget').value,
      diagramType: document.getElementById('wsRelDiagramType').value,
      roleLabel: document.getElementById('wsRelRoleLabel').value,
      tierLevel: document.getElementById('wsRelTierLevel').value,
      periodLabel: document.getElementById('wsRelPeriodLabel').value,
      sortOrder: (state?.codexRelations || []).length + 1
    });
    e.target.reset();
    await refresh();
    renderWorkshopRelationsList();
  } catch (err) {
    alert(err.message);
  }
});

function applyParentTemplateToWorkshopForm(parentId) {
  if (!parentId) return;
  const parent = (state?.codexEntries || []).find(e => e.id === parentId);
  if (!parent) return;

  const discSelect = document.getElementById('wsCodexDiscipline');
  const universeInput = document.getElementById('wsCodexUniverse');
  const descTextarea = document.getElementById('wsCodexDesc');

  if (discSelect && parent.discipline_id && [...discSelect.options].some(o => o.value === parent.discipline_id)) {
    discSelect.value = parent.discipline_id;
  }

  // Перемальовуємо динамічні поля науки та заповнюємо їх значеннями з прототипу
  renderWorkshopDynamicFields();
  const parentAttrs = (parent.attributes && typeof parent.attributes === 'object') ? parent.attributes : {};
  document.querySelectorAll('#wsCodexDynamicFields .ws-dynamic-attr').forEach(el => {
    const key = el.dataset.attrKey;
    if (key && parentAttrs[key] !== undefined && String(parentAttrs[key]).trim() !== '') {
      el.value = String(parentAttrs[key]);
    }
  });

  if (universeInput && !universeInput.value.trim() && parent.universe) {
    universeInput.value = parent.universe;
  }
  if (descTextarea && !descTextarea.value.trim() && parent.description) {
    descTextarea.value = parent.description;
  }
}

function renderEntryDrawingField(entry) {
  const drawing = entry?.attributes?.custom_drawing;
  if (!drawing || typeof drawing !== 'string') return '';
  return `
    <div class="codex-drawing-box">
      <div class="codex-drawing-label">🎨 Графічний макет / Фігура</div>
      <img src="${escapeHtml(drawing)}" alt="Малюнок для ${escapeHtml(entry.title)}" class="codex-drawing-img" />
    </div>
  `;
}

document.getElementById('wsCodexParentEntry')?.addEventListener('change', (e) => {
  applyParentTemplateToWorkshopForm(e.target.value);
});

function renderWorkshopRelationsList() {
  const listEl = document.getElementById('workshopRelationsList');
  if (!listEl || !state) return;

  const user = getCurrentUser();
  const entries = state.codexEntries || [];
  const relations = (state.codexRelations || []).filter(r =>
    user && (user.role === 'admin' || r.author_id === user.id)
  );

  if (!relations.length) {
    listEl.innerHTML = '<p class="subtitle">У вас поки немає створених зв’язків для діаграм.</p>';
    return;
  }

  const typeNames = { tree: '🌳 Дерево', rings: '🎯 Кола', timeline: '⏳ Хронологія', web: '🕸️ Зв’язок' };

  listEl.innerHTML = relations.map(r => {
    const src = entries.find(e => e.id === r.source_id);
    const tgt = entries.find(e => e.id === r.target_id);
    return `
      <div class="chapter-item" style="flex-wrap:wrap;">
        <div>
          <span class="badge">${typeNames[r.diagram_type] || r.diagram_type}</span>
          <strong>${escapeHtml(src?.title || '?')}</strong> → <strong>${escapeHtml(tgt?.title || '?')}</strong>
          ${r.role_label ? `<small class="subtitle">(${escapeHtml(r.role_label)})</small>` : ''}
          ${r.period_label ? `<small class="subtitle">· ${escapeHtml(r.period_label)}</small>` : ''}
        </div>
        <button type="button" class="btn btn-danger" style="padding:0.2rem 0.6rem; font-size:0.8rem;" onclick="deleteWorkshopRelation('${r.id}')">✕</button>
      </div>
    `;
  }).join('');
}

window.deleteWorkshopRelation = async (relId) => {
  try {
    await TaliesinAPI.deleteCodexRelation(relId);
    await refresh();
    renderWorkshopRelationsList();
  } catch (err) {
    alert(err.message);
  }
};

// --- Перехід до картки Кодексу прямо з тексту читалки ---
window.readerReturnContext = null;

window.openCodexTermFromReader = (entryId) => {
  if (typeof openCodexNodePreview === 'function') {
    openCodexNodePreview(entryId);
  }
};

window.quickUnlinkCodexTerm = async (entryId) => {
  const ctx = window.readerReturnContext;
  if (!ctx) return;

  try {
    if (ctx.type === 'chapter') {
      const book = (state.books || []).find(b => b.id === ctx.bookId);
      if (!book) return;
      const nextLinks = (book.codex_ids || []).filter(id => id !== entryId);
      await TaliesinAPI.updateBookCodexLinks(book.id, nextLinks);
      await refresh();
      readChapter(ctx.bookId, ctx.chapterId);
    } else if (ctx.type === 'article') {
      const art = (state.articles || []).find(a => a.id === ctx.articleId);
      if (!art) return;
      const nextLinks = (art.codex_ids || []).filter(id => id !== entryId);
      const nextExcluded = deduplicateList([...(art.excluded_codex_ids || []), entryId]);
      await TaliesinAPI.updateArticleCodexLinks(art.id, {
        codexIds: nextLinks,
        excludedCodexIds: nextExcluded
      });
      await refresh();
      openArticle(ctx.articleId);
    }
  } catch (err) {
    alert(err.message);
  }
};

window.openShapeDrawingEditor = (onSaveCallback) => {
  openModal(`
    <span class="badge">🎨 Графічний редактор фігур</span>
    <h2 style="margin-top:0.5rem;">Побудова геометричної фігури / макета</h2>

    <div style="display:flex; gap:0.4rem; flex-wrap:wrap; align-items:center; margin:0.75rem 0;">
      <select id="drawToolSelect" class="input" style="padding:0.4rem 0.65rem;">
        <option value="free">✏️ Вільна лінія</option>
        <option value="line">📏 Відрізок</option>
        <option value="circle">⭕ Коло</option>
        <option value="rect">⬜ Прямокутник</option>
        <option value="eraser">🧽 Гумка</option>
      </select>
      <input type="color" id="drawColorInput" value="#c5962c" style="width:40px; height:36px; border:none; background:none; cursor:pointer;" />
      <input type="range" id="drawSizeInput" min="1" max="12" value="3" title="Товщина лінії" />
      <button type="button" id="drawClearBtn" class="btn btn-danger" style="padding:0.35rem 0.7rem; font-size:0.82rem;">🗑️ Очистити</button>
    </div>

    <div style="border:1px solid var(--border); border-radius:12px; overflow:hidden; background:#ffffff;">
      <canvas id="shapeEditorCanvas" width="560" height="320" style="width:100%; height:320px; display:block; cursor:crosshair; touch-action:none;"></canvas>
    </div>

    <div style="display:flex; gap:0.5rem; margin-top:0.9rem;">
      <button type="button" id="saveShapeDrawingBtn" class="btn btn-primary">💾 Зберегти фігуру в картку</button>
      <button type="button" class="btn" onclick="closeModal()">Скасувати</button>
    </div>
  `);

  const canvas = document.getElementById('shapeEditorCanvas');
  const ctx = canvas.getContext('2d');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  let drawing = false;
  let startX = 0;
  let startY = 0;
  let snapshot = null;

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  };

  const applyStyle = () => {
    const tool = document.getElementById('drawToolSelect').value;
    const size = Number(document.getElementById('drawSizeInput').value) || 3;
    ctx.strokeStyle = tool === 'eraser' ? '#ffffff' : document.getElementById('drawColorInput').value;
    ctx.lineWidth = tool === 'eraser' ? size * 3 : size;
  };

  const startDraw = (e) => {
    e.preventDefault();
    drawing = true;
    applyStyle();
    const pos = getPos(e);
    startX = pos.x;
    startY = pos.y;
    snapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (document.getElementById('drawToolSelect').value === 'free' || document.getElementById('drawToolSelect').value === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(startX, startY);
    }
  };

  const moveDraw = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const tool = document.getElementById('drawToolSelect').value;
    const pos = getPos(e);
    applyStyle();

    if (tool === 'free' || tool === 'eraser') {
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      return;
    }

    ctx.putImageData(snapshot, 0, 0);
    ctx.beginPath();
    if (tool === 'line') {
      ctx.moveTo(startX, startY);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    } else if (tool === 'rect') {
      ctx.rect(startX, startY, pos.x - startX, pos.y - startY);
      ctx.stroke();
    } else if (tool === 'circle') {
      const r = Math.hypot(pos.x - startX, pos.y - startY);
      ctx.arc(startX, startY, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const endDraw = () => { drawing = false; };

  canvas.addEventListener('mousedown', startDraw);
  canvas.addEventListener('mousemove', moveDraw);
  window.addEventListener('mouseup', endDraw);
  canvas.addEventListener('touchstart', startDraw, { passive: false });
  canvas.addEventListener('touchmove', moveDraw, { passive: false });
  window.addEventListener('touchend', endDraw);

  document.getElementById('drawClearBtn').onclick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  document.getElementById('saveShapeDrawingBtn').onclick = () => {
    const dataUrl = canvas.toDataURL('image/png');
    closeModal();
    if (typeof onSaveCallback === 'function') onSaveCallback(dataUrl);
  };
};

let codexGraphZoom = 1.0;

window.setCodexGraphZoom = (nextZoom) => {
  codexGraphZoom = Math.max(0.35, Math.min(2.5, Number(nextZoom.toFixed(2))));
  refreshActiveTreeCanvases();
  if (codexFilterState.discMenuMode === '2d') {
    renderDisciplinesNavMenu();
  }
};

window.resetCodexGraphZoom = () => {
  codexGraphZoom = 1.0;
  refreshActiveTreeCanvases();
  if (codexFilterState.discMenuMode === '2d') {
    renderDisciplinesNavMenu();
  }
};

window.fitCodexGraphToViewport = (stageWidth = 900) => {
  const viewports = [...document.querySelectorAll('.tree-2d-viewport')];
  const activeViewport = viewports.find(v => v.offsetParent !== null) || viewports[0];
  const availW = Math.max(280, (activeViewport?.clientWidth || 720) - 24);
  const ratio = availW / Math.max(280, Number(stageWidth) || 720);
  codexGraphZoom = Math.max(0.25, Math.min(2.5, Number(ratio.toFixed(2))));
  refreshActiveTreeCanvases();
  if (codexFilterState.discMenuMode === '2d') {
    renderDisciplinesNavMenu();
  }
};

function renderGraphZoomToolbarHtml(stageWidth = 720) {
  const pct = Math.round(codexGraphZoom * 100);
  return `
    <div style="display:inline-flex; align-items:center; gap:0.25rem; background:var(--bg-subtle); border:1px solid var(--border); border-radius:999px; padding:0.15rem 0.45rem;">
      <button type="button" class="btn" style="padding:0.15rem 0.5rem; font-size:0.78rem;" onclick="setCodexGraphZoom(codexGraphZoom - 0.15)" title="Зменшити масштаб">🔍 −</button>
      <span style="font-size:0.76rem; font-weight:700; min-width:42px; text-align:center;">${pct}%</span>
      <button type="button" class="btn" style="padding:0.15rem 0.5rem; font-size:0.78rem;" onclick="setCodexGraphZoom(codexGraphZoom + 0.15)" title="Наблизити">🔍 +</button>
      <button type="button" class="btn" style="padding:0.15rem 0.45rem; font-size:0.74rem;" onclick="fitCodexGraphToViewport(${stageWidth})" title="Помістити весь граф у вікно">⛶</button>
      <button type="button" class="btn" style="padding:0.15rem 0.45rem; font-size:0.74rem;" onclick="resetCodexGraphZoom()" title="Скинути масштаб (100%)">↺</button>
    </div>
  `;
}

let wsDraftShapeModel = null;
let editDraftShapeModel = null;

function createDefaultShapeModel(title = 'Фігура') {
  return {
    title,
    vanishingPoints: [
      { id: 'vp_main', label: 'Точка перспективи 1', x: 280, y: 80 }
    ],
    items: [
      {
        id: 'el_1',
        type: 'rect',
        vpId: 'vp_main',
        x: 180,
        y: 130,
        w: 200,
        h: 110,
        detailLevel: 1, // 1 = базовий, 2 = середній, 3 = дрібний
        color: '#c5962c',
        lineWidth: 2.5
      },
      {
        id: 'el_2',
        type: 'circle',
        vpId: 'vp_main',
        x: 280,
        y: 185,
        r: 28,
        detailLevel: 2,
        color: '#2b6cb0',
        lineWidth: 2
      },
      {
        id: 'el_3',
        type: 'point',
        vpId: 'vp_main',
        x: 340,
        y: 150,
        r: 4,
        detailLevel: 3, // зникає при сильному зменшенні
        color: '#2e8b57',
        lineWidth: 2
      }
    ]
  };
}

function normalizeShapeModel(raw, fallbackTitle = 'Фігура') {
  if (raw && typeof raw === 'object' && Array.isArray(raw.items)) {
    return {
      title: raw.title || fallbackTitle,
      vanishingPoints: Array.isArray(raw.vanishingPoints) && raw.vanishingPoints.length
        ? raw.vanishingPoints
        : [{ id: 'vp_main', label: 'Точка перспективи 1', x: 280, y: 80 }],
      items: raw.items
    };
  }
  return createDefaultShapeModel(fallbackTitle);
}

function shouldRenderItemAtZoom(item, zoom = 1, exportScale = 1) {
  const effectiveZoom = zoom * exportScale;
  const lvl = Number(item.detailLevel) || 1;
  if (effectiveZoom < 0.55 && lvl >= 2) return false;
  if (effectiveZoom < 0.85 && lvl >= 3) return false;

  if (item.type === 'circle' || item.type === 'point') {
    const screenR = (Number(item.r) || 4) * effectiveZoom;
    return screenR >= 3.5;
  }
  if (item.type === 'rect') {
    const screenW = (Number(item.w) || 20) * effectiveZoom;
    const screenH = (Number(item.h) || 20) * effectiveZoom;
    return screenW >= 10 && screenH >= 10;
  }
  return true;
}

function renderShapeModelToSvgString(model, { width = 560, height = 320, zoom = 1, showGuides = true } = {}) {
  const m = normalizeShapeModel(model);
  const vpMap = new Map(m.vanishingPoints.map(vp => [vp.id, vp]));

  const guidesHtml = showGuides
    ? m.vanishingPoints.map(vp => `
        <g>
          <circle cx="${vp.x}" cy="${vp.y}" r="6" fill="none" stroke="#d97706" stroke-width="2" stroke-dasharray="3 2" />
          <text x="${vp.x + 9}" y="${vp.y + 4}" fill="#d97706" font-size="10" font-weight="700">${escapeHtml(vp.label || 'VP')}</text>
        </g>
      `).join('')
    : '';

  const raysHtml = showGuides
    ? m.items
        .filter(it => shouldRenderItemAtZoom(it, zoom, 1))
        .map(it => {
          const vp = vpMap.get(it.vpId) || m.vanishingPoints[0];
          if (!vp) return '';
          return `<line x1="${vp.x}" y1="${vp.y}" x2="${it.x}" y2="${it.y}" stroke="#d97706" stroke-width="0.9" stroke-dasharray="4 4" opacity="0.55" />`;
        }).join('')
    : '';

  const elementsHtml = m.items
    .filter(it => shouldRenderItemAtZoom(it, zoom, 1))
    .map(it => {
      const col = escapeHtml(it.color || '#c5962c');
      const lw = Math.max(1, Number(it.lineWidth) || 2);
      if (it.type === 'circle' || it.type === 'point') {
        const r = Math.max(2, Number(it.r) || 12);
        return `<circle cx="${it.x}" cy="${it.y}" r="${r}" fill="${it.type === 'point' ? col : 'none'}" stroke="${col}" stroke-width="${lw}" />`;
      }
      if (it.type === 'line') {
        const x2 = it.x2 ?? (it.x + 80);
        const y2 = it.y2 ?? it.y;
        return `<line x1="${it.x}" y1="${it.y}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${lw}" />`;
      }
      const w = Math.max(8, Number(it.w) || 80);
      const h = Math.max(8, Number(it.h) || 50);
      return `<rect x="${it.x - w / 2}" y="${it.y - h / 2}" width="${w}" height="${h}" rx="6" fill="none" stroke="${col}" stroke-width="${lw}" />`;
    }).join('');

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block; width:100%; height:auto; background:#ffffff; border-radius:8px;">
      ${raysHtml}
      ${elementsHtml}
      ${guidesHtml}
    </svg>
  `;
}

function getLinkedStoryEntriesForCodex(entry) {
  const all = state?.codexEntries || [];
  const rels = state?.codexRelations || [];
  const linkedIds = new Set();

  rels.forEach(r => {
    if (r.source_id === entry.id) linkedIds.add(r.target_id);
    if (r.target_id === entry.id) linkedIds.add(r.source_id);
  });

  return all.filter(e =>
    (e.discipline_id === 'dramaturgy' && !e.is_system_primitive) &&
    (linkedIds.has(e.id) || (entry.universe && e.universe && entry.universe.includes(entry.universe.split(',')[0].trim())))
  );
}

function renderEntryVisualAndStoryBlock(entry) {
  const hasShape = Boolean(entry?.attributes?.shape_model);
  const stories = getLinkedStoryEntriesForCodex(entry);
  const storyAttr = entry?.attributes?.linked_story_title;

  const shapeHtml = hasShape
    ? `
      <div class="codex-drawing-box">
        <div class="codex-drawing-label">📐 Координатна геометрія та перспектива</div>
        ${renderShapeModelToSvgString(entry.attributes.shape_model, { showGuides: false })}
      </div>
    `
    : '';

  const storyHtml = (stories.length || storyAttr)
    ? `
      <div style="margin:0.65rem 0; padding:0.55rem 0.75rem; border-radius:10px; background:var(--bg-subtle); border:1px solid var(--border);">
        <strong style="font-size:0.78rem; color:var(--accent);">🎬 Пов’язаний сюжет:</strong>
        <div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-top:0.35rem;">
          ${storyAttr ? `<span class="badge">${escapeHtml(storyAttr)}</span>` : ''}
          ${stories.map(s => `<button type="button" class="badge" style="cursor:pointer;" onclick="openCodexNodePreview('${s.id}')">${escapeHtml(s.title)}</button>`).join('')}
        </div>
      </div>
    `
    : '';

  return `${shapeHtml}${storyHtml}`;
}

window.openCoordinateShapeEditor = (initialModel, onSaveCallback) => {
  const model = normalizeShapeModel(initialModel);
  let activeZoom = 1.0;
  let selectedItemId = model.items[0]?.id || null;
  let dragTarget = null; // { kind: 'item' | 'vp', id, startX, startY, origX, origY }

  openModal(`
    <span class="badge">📐 Координатний редактор фігур та перспективи</span>
    <h2 style="margin-top:0.45rem;">Точки перспективи та редаговані координати</h2>

    <div style="display:flex; gap:0.4rem; flex-wrap:wrap; align-items:center; margin:0.65rem 0;">
      <select id="coordAddType" class="input" style="padding:0.35rem 0.6rem;">
        <option value="rect">+ Прямокутник</option>
        <option value="circle">+ Коло</option>
        <option value="point">+ Дрібна деталь (LOD 3)</option>
      </select>
      <select id="coordDetailSelect" class="input" style="padding:0.35rem 0.6rem;">
        <option value="1">Рівень 1 (основний)</option>
        <option value="2">Рівень 2 (середній)</option>
        <option value="3">Рівень 3 (дрібний, зникає при зум-ауті)</option>
      </select>
      <button type="button" id="coordAddElemBtn" class="btn">+ Додати елемент</button>
      <button type="button" id="coordAddVpBtn" class="btn">+ Точка перспективи</button>
    </div>

    <div style="display:flex; gap:0.4rem; flex-wrap:wrap; align-items:center; margin-bottom:0.65rem;">
      <button type="button" class="btn" style="padding:0.2rem 0.55rem; font-size:0.78rem;" id="coordZoomOutBtn">🔍 −</button>
      <span id="coordZoomLabel" class="badge">Масштаб: 100%</span>
      <button type="button" class="btn" style="padding:0.2rem 0.55rem; font-size:0.78rem;" id="coordZoomInBtn">🔍 +</button>
      <button type="button" class="btn" style="padding:0.2rem 0.55rem; font-size:0.78rem;" id="coordExportJsonBtn">💾 Формат координат (.json)</button>
      <button type="button" class="btn" style="padding:0.2rem 0.55rem; font-size:0.78rem;" id="coordExportPngBtn">🖼️ Зображення (.png)</button>
      <label class="btn" style="padding:0.2rem 0.55rem; font-size:0.78rem; cursor:pointer;">
        📂 Імпорт .json
        <input type="file" id="coordImportJsonInput" accept=".json,application/json" hidden />
      </label>
    </div>

    <div id="coordCanvasWrap" style="border:1px solid var(--border); border-radius:12px; padding:0.5rem; background:var(--bg-subtle); overflow:auto;"></div>

    <div id="coordInspectorBox" style="margin-top:0.65rem; font-size:0.84rem;"></div>

    <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-top:0.9rem;">
      <button type="button" id="coordSaveModelBtn" class="btn btn-primary">✓ Зберегти координати</button>
      <button type="button" class="btn" onclick="closeModal()">Закрити</button>
    </div>
  `);

  const redraw = () => {
    document.getElementById('coordZoomLabel').textContent = `Масштаб: ${Math.round(activeZoom * 100)}%`;
    const wrap = document.getElementById('coordCanvasWrap');
    wrap.innerHTML = `
      <div style="width:${Math.round(560 * activeZoom)}px; transform:scale(${activeZoom}); transform-origin:top left;">
        ${renderShapeModelToSvgString(model, { width: 560, height: 320, zoom: activeZoom, showGuides: true })}
      </div>
    `;

    const svg = wrap.querySelector('svg');
    if (svg) {
      svg.onmousedown = (e) => {
        const rect = svg.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 560;
        const y = ((e.clientY - rect.top) / rect.height) * 320;

        const hitVp = model.vanishingPoints.find(vp => Math.hypot(vp.x - x, vp.y - y) < 14);
        if (hitVp) {
          dragTarget = { kind: 'vp', id: hitVp.id, origX: hitVp.x, origY: hitVp.y, startX: x, startY: y };
          return;
        }

        const hitItem = [...model.items].reverse().find(it =>
          shouldRenderItemAtZoom(it, activeZoom, 1) && Math.hypot(it.x - x, it.y - y) < 28
        );
        if (hitItem) {
          selectedItemId = hitItem.id;
          dragTarget = { kind: 'item', id: hitItem.id, origX: hitItem.x, origY: hitItem.y, startX: x, startY: y };
          renderInspector();
        }
      };

      svg.onmousemove = (e) => {
        if (!dragTarget) return;
        const rect = svg.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 560;
        const y = ((e.clientY - rect.top) / rect.height) * 320;
        const dx = Math.round(x - dragTarget.startX);
        const dy = Math.round(y - dragTarget.startY);

        if (dragTarget.kind === 'vp') {
          const vp = model.vanishingPoints.find(v => v.id === dragTarget.id);
          if (vp) { vp.x = Math.max(10, Math.min(550, dragTarget.origX + dx)); vp.y = Math.max(10, Math.min(310, dragTarget.origY + dy)); }
        } else {
          const it = model.items.find(i => i.id === dragTarget.id);
          if (it) { it.x = Math.max(10, Math.min(550, dragTarget.origX + dx)); it.y = Math.max(10, Math.min(310, dragTarget.origY + dy)); }
        }
        redraw();
      };

      window.onmouseup = () => { dragTarget = null; };
    }
    renderInspector();
  };

  const renderInspector = () => {
    const box = document.getElementById('coordInspectorBox');
    const it = model.items.find(i => i.id === selectedItemId);
    if (!it) {
      box.innerHTML = '<small class="subtitle">Клікніть по елементу на полотні, щоб змінити його координати або розмір.</small>';
      return;
    }
    box.innerHTML = `
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center; padding:0.5rem; background:var(--bg-surface); border-radius:8px; border:1px solid var(--border);">
        <strong>Елемент (${escapeHtml(it.type)}):</strong>
        <label>X: <input type="number" id="inspX" class="input" style="width:72px; padding:0.2rem 0.4rem;" value="${it.x}" /></label>
        <label>Y: <input type="number" id="inspY" class="input" style="width:72px; padding:0.2rem 0.4rem;" value="${it.y}" /></label>
        ${it.type === 'rect' ? `<label>W: <input type="number" id="inspW" class="input" style="width:72px; padding:0.2rem 0.4rem;" value="${it.w || 80}" /></label>` : ''}
        ${it.type === 'circle' || it.type === 'point' ? `<label>R: <input type="number" id="inspR" class="input" style="width:72px; padding:0.2rem 0.4rem;" value="${it.r || 12}" /></label>` : ''}
        <button type="button" class="btn btn-danger" style="padding:0.2rem 0.5rem; font-size:0.78rem;" id="inspDelBtn">✕</button>
      </div>
    `;
    document.getElementById('inspX')?.addEventListener('change', (e) => { it.x = Number(e.target.value) || 0; redraw(); });
    document.getElementById('inspY')?.addEventListener('change', (e) => { it.y = Number(e.target.value) || 0; redraw(); });
    document.getElementById('inspW')?.addEventListener('change', (e) => { it.w = Math.max(8, Number(e.target.value) || 40); redraw(); });
    document.getElementById('inspR')?.addEventListener('change', (e) => { it.r = Math.max(2, Number(e.target.value) || 8); redraw(); });
    document.getElementById('inspDelBtn')?.addEventListener('click', () => {
      model.items = model.items.filter(x => x.id !== it.id);
      selectedItemId = model.items[0]?.id || null;
      redraw();
    });
  };

  document.getElementById('coordZoomInBtn').onclick = () => { activeZoom = Math.min(2.2, Number((activeZoom + 0.15).toFixed(2))); redraw(); };
  document.getElementById('coordZoomOutBtn').onclick = () => { activeZoom = Math.max(0.35, Number((activeZoom - 0.15).toFixed(2))); redraw(); };

  document.getElementById('coordAddElemBtn').onclick = () => {
    const type = document.getElementById('coordAddType').value;
    const detailLevel = Number(document.getElementById('coordDetailSelect').value) || 1;
    const newItem = {
      id: 'el_' + Date.now(),
      type,
      vpId: model.vanishingPoints[0].id,
      x: 240,
      y: 160,
      w: 90,
      h: 60,
      r: type === 'point' ? 4 : 24,
      detailLevel,
      color: type === 'point' ? '#2e8b57' : '#2b6cb0',
      lineWidth: 2
    };
    model.items.push(newItem);
    selectedItemId = newItem.id;
    redraw();
  };

  document.getElementById('coordAddVpBtn').onclick = () => {
    model.vanishingPoints.push({
      id: 'vp_' + Date.now(),
      label: `VP ${model.vanishingPoints.length + 1}`,
      x: 120 + model.vanishingPoints.length * 90,
      y: 60
    });
    redraw();
  };

  document.getElementById('coordExportJsonBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(model, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(model.title || 'shape').replace(/\s+/g, '_')}.shape.json`;
    a.click();
  };

  document.getElementById('coordExportPngBtn').onclick = () => {
    const svgStr = renderShapeModelToSvgString(model, { width: 560, height: 320, zoom: activeZoom, showGuides: false });
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 560;
      c.height = 320;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = `${(model.title || 'shape').replace(/\s+/g, '_')}.png`;
      a.click();
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  };

  document.getElementById('coordImportJsonInput').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const norm = normalizeShapeModel(parsed, model.title);
        model.vanishingPoints = norm.vanishingPoints;
        model.items = norm.items;
        selectedItemId = model.items[0]?.id || null;
        redraw();
      } catch {
        alert('Некоректний файл координат .json');
      }
    };
    reader.readAsText(file);
  };

  document.getElementById('coordSaveModelBtn').onclick = () => {
    closeModal();
    if (typeof onSaveCallback === 'function') onSaveCallback(model);
  };

  redraw();
};

// Дерево коментарів до картки Кодексу (зберігається локально або в attributes.tree_comments)
function renderCodexCommentTreeNodes(comments = [], entryId, parentCommentId = null, depth = 0) {
  const children = comments.filter(c => (c.parent_id || null) === parentCommentId);
  if (!children.length) return '';

  return children.map(c => `
    <div style="margin-left:${Math.min(48, depth * 16)}px; margin-top:0.45rem; padding:0.5rem 0.7rem; border-left:2px solid var(--accent); border-radius:8px; background:var(--bg-subtle);">
      <div style="display:flex; justify-content:space-between; gap:0.4rem; font-size:0.8rem;">
        <strong>${escapeHtml(c.author || 'Мандрівник')}</strong>
        <button type="button" class="author-link" style="font-size:0.76rem;" onclick="replyToCodexComment('${entryId}', '${c.id}')">↩ Відповісти</button>
      </div>
      <div style="font-size:0.88rem; margin-top:0.2rem; white-space:pre-line;">${escapeHtml(c.text)}</div>
      ${renderCodexCommentTreeNodes(comments, entryId, c.id, depth + 1)}
    </div>
  `).join('');
}

window.replyToCodexComment = async (entryId, parentCommentId = null) => {
  const user = getCurrentUser();
  if (!user) return openAuthModal();
  const entry = (state?.codexEntries || []).find(e => e.id === entryId);
  if (!entry) return;

  const text = prompt('Напишіть коментар / відповідь у гілку:');
  if (!text || !text.trim()) return;

  const attrs = { ...(entry.attributes || {}) };
  const comments = Array.isArray(attrs.tree_comments) ? [...attrs.tree_comments] : [];
  comments.push({
    id: 'cmt_' + Date.now(),
    parent_id: parentCommentId || null,
    author: user.name || user.email || 'Бард',
    text: text.trim(),
    created_at: new Date().toISOString()
  });
  attrs.tree_comments = comments;

  try {
    await TaliesinAPI.updateCodexEntry(entry.id, {
      title: entry.title,
      category: entry.category,
      disciplineId: entry.discipline_id,
      parentEntryId: entry.parent_entry_id,
      attributes: attrs,
      universe: entry.universe,
      description: entry.description,
      isShared: entry.is_shared,
      visualStyle: entry.visual_style,
      isSystemPrimitive: entry.is_system_primitive
    });
    await refresh();
    renderGlobalCodex();
  } catch (err) {
    alert(err.message);
  }
};
