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

function renderCodexDiagram() {
  const canvas = document.getElementById('diagramCanvasArea');
  if (!canvas || !state) return;

  const kind = document.getElementById('diagramTypeSelect')?.value || 'tree';
  const rootId = document.getElementById('diagramRootSelect')?.value || '';

  if (!rootId) {
    canvas.innerHTML = '<p class="subtitle">Оберіть кореневу сутність у списку вище (або натисніть 🌳 на картці Кодексу), щоб відкрити діаграму.</p>';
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