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

const BRANCH_PALETTE = [
  '#c5962c', '#2e8b57', '#2b6cb0', '#805ad5', '#c53030', '#0d9488', '#d97706'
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
  const usedKeys = new Set(['tree_comments', 'shape_model', 'linked_story_title', 'diagram_x', 'diagram_y']);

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
    if (typeof populateDiagramControls === 'function') populateDiagramControls();
    if (typeof renderCodexDiagram === 'function') renderCodexDiagram();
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
  if (typeof populateDiagramControls === 'function') populateDiagramControls();
  if (!document.getElementById('codexDiagramsView')?.classList.contains('hidden') && typeof renderCodexDiagram === 'function') {
    renderCodexDiagram();
  }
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

window.openCodexNodePreview = (entryId) => {
  const entry = (state?.codexEntries || []).find(e => e.id === entryId);
  if (!entry) return;

  const entries = state.codexEntries || [];
  const relations = state.codexRelations || [];
  const parentEntry = entry.parent_entry_id ? entries.find(p => p.id === entry.parent_entry_id) : null;
  const universeTagsHtml = renderUniverseTags(entry.universe, false);

  const relatedList = relations
    .filter(r => r.source_id === entry.id || r.target_id === entry.id)
    .map(r => {
      const isSource = r.source_id === entry.id;
      const other = entries.find(e => e.id === (isSource ? r.target_id : r.source_id));
      if (!other) return '';
      const arrow = isSource ? '→' : '←';
      const role = r.role_label ? ` (${escapeHtml(r.role_label)})` : '';
      const period = r.period_label ? ` · ${escapeHtml(r.period_label)}` : '';
      return `
        <div class="chapter-item" style="flex-wrap:wrap;">
          <span>${arrow} <strong>${escapeHtml(other.title)}</strong><small class="subtitle">${role}${period}</small></span>
          <button type="button" class="btn" style="padding:0.2rem 0.6rem; font-size:0.8rem;" onclick="openCodexNodePreview('${other.id}')">Відкрити</button>
        </div>
      `;
    })
    .filter(Boolean)
    .join('');

  openModal(`
    <div style="display:flex; gap:0.4rem; flex-wrap:wrap; align-items:center; padding-right:2rem;">
      ${renderCanonBadge(entry.canon_status)}
      <span class="badge">${escapeHtml(getDisciplineTitle(entry))}</span>
    </div>
    <h2 style="margin-top:0.55rem;">${escapeHtml(entry.title)}</h2>

    ${window.readerReturnContext ? `
      <div style="margin-bottom:0.75rem;">
        <button type="button" class="btn btn-primary" style="font-size:0.84rem;" onclick="returnFromCodexPreview()">
          ← Повернутися до читання
        </button>
      </div>
    ` : ''}

    ${parentEntry ? `
      <div style="margin-bottom:0.5rem;">
        <button type="button" class="lineage-pill" onclick="openCodexNodePreview('${parentEntry.id}')">
          🧬 Базується на: <strong>${escapeHtml(parentEntry.title)}</strong>
        </button>
      </div>
    ` : ''}

    ${universeTagsHtml ? `<div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-bottom:0.65rem;">${universeTagsHtml}</div>` : ''}

    ${renderEntryAttributes(entry)}
    ${renderEntryVisualAndStoryBlock(entry)}

    ${entry.description ? `<div style="white-space:pre-line; margin:0.8rem 0 1.2rem; color:var(--text-main);">${escapeHtml(entry.description)}</div>` : ''}

    <div style="display:flex; gap:0.5rem; flex-wrap:wrap; margin-bottom:1.2rem;">
      <button type="button" class="btn btn-primary" onclick="closeModal(); openEntryDiagram('${entry.id}')">🌳 Зробити центром діаграми</button>
      <button type="button" class="btn" onclick="closeModal(); focusCodexEntry('${entry.id}')">📋 Показати в картках</button>
    </div>

    ${relatedList ? `
      <hr style="margin:1rem 0; border-color:var(--border);" />
      <h4>🔗 Пов'язані сутності</h4>
      <div>${relatedList}</div>
    ` : ''}
  `);
};

window.returnFromCodexPreview = () => {
  const ctx = window.readerReturnContext;
  window.readerReturnContext = null;
  if (!ctx) return closeModal();
  if (ctx.type === 'chapter') {
    readChapter(ctx.bookId, ctx.chapterId);
  } else if (ctx.type === 'article') {
    openArticle(ctx.articleId);
  } else {
    closeModal();
  }
};

window.openEntryDiagram = (entryId) => {
  switchCodexMode('diagrams');
  const rootSelect = document.getElementById('diagramRootSelect');
  if (rootSelect) {
    if (![...rootSelect.options].some(o => o.value === entryId)) {
      selectCodexDiscipline('all');
      if (typeof populateDiagramControls === 'function') populateDiagramControls();
    }
    rootSelect.value = entryId;
  }
  if (typeof renderCodexDiagram === 'function') renderCodexDiagram();
};

// --- Майстерня: Перемикач 1D Форми / 2D Візуальний редактор дерева ---
let wsCodexEditorMode = '1d';

function switchWorkshopCodexMode(mode) {
  wsCodexEditorMode = mode;
  document.getElementById('wsCodexMode1DBtn')?.classList.toggle('active', mode === '1d');
  document.getElementById('wsCodexMode2DBtn')?.classList.toggle('active', mode === '2d');
  document.getElementById('wsCodex1DFormsWrap')?.classList.toggle('hidden', mode !== '1d');
  document.getElementById('wsCodex2DEditorWrap')?.classList.toggle('hidden', mode !== '2d');

  if (mode === '2d' && typeof renderWorkshop2DEditor === 'function') {
    renderWorkshop2DEditor();
  }
}

document.getElementById('wsCodexMode1DBtn')?.addEventListener('click', () => switchWorkshopCodexMode('1d'));
document.getElementById('wsCodexMode2DBtn')?.addEventListener('click', () => switchWorkshopCodexMode('2d'));
document.getElementById('ws2DRootSelect')?.addEventListener('change', () => {
  if (typeof renderWorkshop2DEditor === 'function') renderWorkshop2DEditor();
});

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

  if (typeof DiagramRegistry?.syncSelectors === 'function') {
    DiagramRegistry.syncSelectors();
  }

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

  if (wsCodexEditorMode === '2d' && typeof renderWorkshop2DEditor === 'function') {
    renderWorkshop2DEditor();
  }

  renderWorkshopRelationsList();
}

document.getElementById('wsCodexDiscipline')?.addEventListener('change', renderWorkshopDynamicFields);

let wsDraftShapeModel = null;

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

  const registeredMap = new Map(
    (DiagramRegistry?.getAll?.() || []).map(item => [item.kind, item.label])
  );

  listEl.innerHTML = relations.map(r => {
    const src = entries.find(e => e.id === r.source_id);
    const tgt = entries.find(e => e.id === r.target_id);
    const typeLabel = registeredMap.get(r.diagram_type) || r.diagram_type;
    return `
      <div class="chapter-item" style="flex-wrap:wrap;">
        <div>
          <span class="badge">${escapeHtml(typeLabel)}</span>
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

// --- Координатний редактор фігур та перспектив ---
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
        detailLevel: 1,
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
        detailLevel: 3,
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
  let dragTarget = null;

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
```[cite: 3]

<FollowUp label="Since you're refactoring and splitting the codex module across files, I can generate a quick integration check for codex.js, codex-diagrams.js, and codex-cards.js every Sunday at 4 PM to help you stay consistent. Would you like me to schedule that?" query="Yes, schedule a quick integration check for codex.js, codex-diagrams.js, and codex-cards.js every Sunday at 4 PM."/>