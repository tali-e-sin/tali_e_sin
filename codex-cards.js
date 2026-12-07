// Єдина функція для побудови діаграми і в Кодексі, і в Майстерні
function mountCodexDiagramInContainer(containerId, rootId, kind = 'tree') {
  const entries = state?.codexEntries || [];
  const relations = state?.codexRelations || [];
  if (!rootId || !entries.length) return;

  const visited = new Set();
  const nodes = [];
  const edges = [];

  const walk = (id, generation = 0) => {
    const entry = entries.find(e => e.id === id);
    if (!entry) return;

    const rel = relations.find(r => r.target_id === id);
    if (!nodes.some(n => n.id === String(entry.id))) {
      nodes.push({
        id: String(entry.id),
        title: entry.title,
        generation,
        importance: entry.canon_status === 'official' ? 2 : 1,
        x: entry.attributes?.diagram_x,
        y: entry.attributes?.diagram_y,
        period: rel?.period_label || '',
        role: rel?.role_label || ''
      });
    }

    if (visited.has(id)) return;
    visited.add(id);

    const children = relations
      .filter(r => r.source_id === id)
      .map(r => ({ targetId: r.target_id, role: r.role_label || '' }));

    entries
      .filter(e => e.parent_entry_id === id)
      .forEach(e => children.push({ targetId: e.id, role: 'Варіація' }));

    children.forEach(ch => {
      edges.push({ source: String(id), target: String(ch.targetId), label: ch.role });
      walk(ch.targetId, generation + 1);
    });
  };

  walk(rootId, 0);
  CodexDiagramController.mount(containerId, { nodes, edges, kind });
}

function ensureDiagramRootOptions() {
  const select = document.getElementById('diagramRootSelect');
  const entries = state?.codexEntries || [];
  if (!select || !entries.length) return;

  if (select.options.length <= 1) {
    const prev = select.value;
    select.innerHTML = `<option value="">-- Оберіть кореневу сутність --</option>` +
      entries.map(e => `<option value="${e.id}">${escapeHtml(e.title)} (${escapeHtml(getDisciplineTitle(e))})</option>`).join('');
    if (prev && entries.some(e => e.id === prev)) select.value = prev;
  }
}

function renderCodexDiagram() {
  const canvas = document.getElementById('diagramCanvasArea');
  if (!canvas || !state) return;

  ensureDiagramRootOptions();
  DiagramRegistry.syncSelectors();

  const kind = document.getElementById('diagramTypeSelect')?.value || 'tree';
  const rootSelect = document.getElementById('diagramRootSelect');
  let rootId = rootSelect?.value || '';

  if (!rootId && (state.codexEntries || []).length > 0) {
    rootId = state.codexEntries[0].id;
    if (rootSelect) rootSelect.value = rootId;
  }

  if (!rootId) {
    canvas.innerHTML = '<p class="subtitle">Записів для побудови діаграми поки немає.</p>';
    return;
  }

  mountCodexDiagramInContainer('diagramCanvasArea', rootId, kind);
}
function renderWorkshop2DEditor() {
  const select = document.getElementById('ws2DRootSelect');
  const canvas = document.getElementById('ws2DCanvasArea');
  if (!select || !canvas || !state) return;

  DiagramRegistry.syncSelectors();
  const entries = state.codexEntries || [];
  const prev = select.value;
  select.innerHTML = `<option value="">-- Оберіть корінь для редагування --</option>` +
    entries.map(e => `<option value="${e.id}">${escapeHtml(e.title)} (${escapeHtml(getDisciplineTitle(e))})</option>`).join('');
  if (prev && entries.some(e => e.id === prev)) select.value = prev;

  if (!select.value) {
    canvas.innerHTML = '<p class="subtitle">Оберіть корінь сутності вище, щоб редагувати схему.</p>';
    return;
  }

  const kind = document.getElementById('ws2DDiagramType')?.value || 'tree';
  mountCodexDiagramInContainer('ws2DCanvasArea', select.value, kind);
}

CodexDiagramController.setActionHandlers({
  add: async (sourceEntryId) => {
    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
    if (!user && typeof openAuthModal === 'function') return openAuthModal();

    const parentEntry = (state?.codexEntries || []).find(e => String(e.id) === String(sourceEntryId));
    const title = prompt(`Назва нового вузла для «${parentEntry?.title || sourceEntryId}»:`);
    if (!title || !title.trim()) return;

    try {
      const created = await TaliesinAPI.createCodexEntry({
        title: title.trim(),
        category: parentEntry?.category || 'Загальне',
        disciplineId: parentEntry?.discipline_id || 'mythology',
        parentEntryId: parentEntry?.id || null,
        canonStatus: 'community',
        attributes: {},
        universe: parentEntry?.universe || '',
        description: '',
        isShared: true
      });

      const newId = created?.id || created?.data?.id;
      if (newId && typeof TaliesinAPI?.createCodexRelation === 'function') {
        const activeKind = document.getElementById('ws2DDiagramType')?.value
          || document.getElementById('diagramTypeSelect')?.value
          || 'tree';
        await TaliesinAPI.createCodexRelation({
          sourceId: sourceEntryId,
          targetId: newId,
          diagramType: activeKind,
          roleLabel: 'Зв’язок',
          tierLevel: '',
          periodLabel: '',
          sortOrder: (state?.codexRelations || []).length + 1
        });
      }

      if (typeof refresh === 'function') await refresh();
      renderCodexDiagram();
      renderWorkshop2DEditor();
    } catch (err) {
      alert(err.message);
    }
  },

  edit: (entryId) => {
    if (typeof window.openEditCodexModal === 'function') {
      window.openEditCodexModal(entryId);
    }
  },

  delete: async (entryId) => {
    if (!confirm('Видалити цей запис Кодексу?')) return;
    try {
      if (typeof window.deleteGlobalCodexEntry === 'function') {
        await window.deleteGlobalCodexEntry(entryId);
      } else if (typeof TaliesinAPI?.deleteCodexEntryById === 'function') {
        await TaliesinAPI.deleteCodexEntryById(entryId);
        if (typeof refresh === 'function') await refresh();
      }
      renderCodexDiagram();
      renderWorkshop2DEditor();
    } catch (err) {
      alert(err.message);
    }
  }
});
