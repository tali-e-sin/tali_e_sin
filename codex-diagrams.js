// ============================================================================
// СПІЛЬНИЙ РЕЄСТР ВИДІВ ДІАГРАМ (ПРАЦЮЄ І В КОДЕКСІ, І В МАЙСТЕРНІ)
// ============================================================================
const DiagramRegistry = {
  items: new Map(),

  register(kind, { label, renderer }) {
    this.items.set(kind, { kind, label: label || kind, renderer });
  },

  getAll() {
    return [...this.items.values()];
  },

  getRenderer(kind) {
    return (this.items.get(kind) || this.items.values().next().value)?.renderer;
  },

  renderOptionsHtml(selectedKind = 'tree') {
    return this.getAll()
      .map(d => `<option value="${escapeHtml(d.kind)}" ${d.kind === selectedKind ? 'selected' : ''}>${escapeHtml(d.label)}</option>`)
      .join('');
  },

  syncSelectors(selectedKind) {
    ['diagramTypeSelect', 'wsRelDiagramType', 'ws2DDiagramType'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const currentVal = selectedKind || el.value || 'tree';
      el.innerHTML = this.renderOptionsHtml(currentVal);
      if ([...el.options].some(o => o.value === currentVal)) {
        el.value = currentVal;
      }
    });
  }
};

// ============================================================================
// ЯДРО ДІАГРАМ: СТАН, МУЛЬТИ-ВИБІР, ПРЯМЕ РЕДАГУВАННЯ ТА LOD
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
        x: Number.isFinite(Number(n.x)) ? Number(n.x) : 80 + (idx % 4) * 210,
        y: Number.isFinite(Number(n.y)) ? Number(n.y) : 80 + Math.floor(idx / 4) * 140,
        generation: Number.isFinite(Number(n.generation)) ? Number(n.generation) : 0,
        importance: Number.isFinite(Number(n.importance)) ? Number(n.importance) : 1
      })),
      edges: edges.map(e => ({ ...e, source: String(e.source), target: String(e.target) }))
    };
  },

  getVisibleNodes(session) {
    const z = session.zoom || 1;
    return session.nodes.filter(node => {
      if (!session.showAllGenerations && Number.isFinite(session.maxGeneration) && node.generation > session.maxGeneration) {
        return false;
      }
      const imp = node.importance || 1;
      if (z < 0.45 && imp < 2) return false;
      if (z < 0.7 && imp < 1) return false;
      return true;
    });
  },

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

  clearSelection(session) {
    session.selectedIds.clear();
  },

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
// ШАР ПОКАЗУ ТА ПЕРЕТВОРЕНЬ ДІАГРАМ
// ============================================================================
const CodexDiagramPresenter = {
  registerKind(kind, label, rendererFn) {
    DiagramRegistry.register(kind, { label, renderer: rendererFn });
    DiagramRegistry.syncSelectors();
  },

  layoutAllGenerations(session, { colGap = 230, rowGap = 140, startX = 70, startY = 70 } = {}) {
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

  fitToViewport(session, containerWidth = 900, containerHeight = 500, padding = 80) {
    if (!session.nodes.length) {
      session.zoom = 1;
      session.panX = 0;
      session.panY = 0;
      return;
    }
    const xs = session.nodes.map(n => n.x);
    const ys = session.nodes.map(n => n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs) + 190;
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys) + 100;

    const scaleX = (containerWidth - padding) / Math.max(120, maxX - minX);
    const scaleY = (containerHeight - padding) / Math.max(120, maxY - minY);

    session.zoom = Math.max(0.3, Math.min(1.5, Number(Math.min(scaleX, scaleY).toFixed(2))));
    session.panX = Math.round(padding / 2 - minX * session.zoom);
    session.panY = Math.round(padding / 2 - minY * session.zoom);
  },

  renderToolbarHtml(session, containerId) {
    const selCount = session.selectedIds.size;
    return `
      <div class="codex-diagram-toolbar" style="display:flex; flex-wrap:wrap; gap:0.45rem; align-items:center; justify-content:space-between; margin-bottom:0.75rem; padding:0.55rem 0.75rem; border-radius:12px; background:var(--bg-subtle); border:1px solid var(--border);">
        <div style="display:flex; flex-wrap:wrap; gap:0.4rem; align-items:center;">
          <label style="font-size:0.8rem; display:flex; align-items:center; gap:0.35rem;">
            <span>Вид:</span>
            <select class="input" style="padding:0.25rem 0.5rem; font-size:0.82rem;" onchange="CodexDiagramController.switchKind('${containerId}', this.value)">
              ${DiagramRegistry.renderOptionsHtml(session.kind)}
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
    const renderer = DiagramRegistry.getRenderer(session.kind);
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
// КОНТРОЛЕР ПОДІЙ: ПРЯМЕ РЕДАГУВАННЯ, МУЛЬТИ-ВИБІР ТА СИНХРОНІЗАЦІЯ
// ============================================================================
const CodexDiagramController = {
  sessions: new Map(),
  dragState: null,

  mount(containerId, { nodes, edges, kind = 'tree' }) {
    const resolvedKind = DiagramRegistry.items.has(kind) ? kind : 'tree';
    const session = CodexDiagramCore.createSession({ nodes, edges, kind: resolvedKind, showAllGenerations: true });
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
    DiagramRegistry.syncSelectors(nextKind);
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

// ============================================================================
// ЗАРЕЄСТРОВАНІ ВИДИ ДІАГРАМ
// ============================================================================
CodexDiagramPresenter.registerKind('tree', '🌳 Дерево поколінь', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const visibleSet = new Set(visibleNodes.map(n => n.id));
  const posMap = new Map(visibleNodes.map(n => [n.id, n]));
  const showDetails = CodexDiagramCore.shouldShowDetails(session);

  const lines = session.edges
    .filter(e => visibleSet.has(e.source) && visibleSet.has(e.target))
    .map(e => {
      const a = posMap.get(e.source);
      const b = posMap.get(e.target);
      return `<line x1="${a.x + 85}" y1="${a.y + 28}" x2="${b.x + 85}" y2="${b.y + 28}" stroke="var(--accent)" stroke-width="2" opacity="0.75" />`;
    }).join('');

  const cards = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; width:175px; padding:0.55rem 0.7rem; border-radius:12px; cursor:grab; user-select:none;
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

CodexDiagramPresenter.registerKind('graph2d', '🕸️ 2D Граф зв’язків', (session) => {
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
           style="position:absolute; left:${n.x}px; top:${n.y}px; min-width:52px; padding:0.45rem 0.65rem; border-radius:999px; cursor:grab; user-select:none; text-align:center;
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

CodexDiagramPresenter.registerKind('story_split', '📜 Сюжет та події', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const showDetails = CodexDiagramCore.shouldShowDetails(session);

  const items = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; width:200px; padding:0.6rem 0.75rem; border-left:4px solid ${isSel ? '#d97706' : 'var(--accent)'}; border-radius:8px; cursor:grab; user-select:none;
                  background:var(--bg-subtle); border-top:1px solid var(--border); border-right:1px solid var(--border); border-bottom:1px solid var(--border);">
        <div style="font-size:0.72rem; text-transform:uppercase; opacity:0.75;">Шар / Покоління ${n.generation}</div>
        <div style="font-weight:700; font-size:0.86rem; margin-top:0.15rem;">${escapeHtml(n.title || n.id)}</div>
        ${showDetails && n.period ? `<div style="font-size:0.75rem; margin-top:0.2rem;">⏳ ${escapeHtml(n.period)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:1800px; height:1200px; transform:translate(${session.panX}px, ${session.panY}px) scale(${session.zoom}); transform-origin:0 0;">
      ${items}
    </div>
  `;
});

CodexDiagramPresenter.registerKind('timeline', '⏳ Хронологія', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const showDetails = CodexDiagramCore.shouldShowDetails(session);

  const items = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; width:190px; padding:0.55rem 0.7rem; border-radius:10px; cursor:grab; user-select:none;
                  background:var(--bg-subtle); border:2px solid ${isSel ? 'var(--accent)' : 'var(--border)'};">
        <span class="badge">${escapeHtml(n.period || `Етап ${n.generation + 1}`)}</span>
        <div style="font-weight:700; font-size:0.85rem; margin-top:0.25rem;">${escapeHtml(n.title || n.id)}</div>
        ${showDetails && n.role ? `<div style="font-size:0.74rem; opacity:0.8;">${escapeHtml(n.role)}</div>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:1800px; height:1200px; transform:translate(${session.panX}px, ${session.panY}px) scale(${session.zoom}); transform-origin:0 0;">
      ${items}
    </div>
  `;
});

CodexDiagramPresenter.registerKind('rings', '🎯 Кола / Ієрархія', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const items = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; padding:0.5rem 0.8rem; border-radius:14px; cursor:grab; user-select:none;
                  background:var(--bg-subtle); border:2px solid ${isSel ? 'var(--accent)' : '#2e8b57'};">
        <strong style="font-size:0.84rem;">${escapeHtml(n.title || n.id)}</strong>
        <div style="font-size:0.72rem; opacity:0.75;">Рівень ${n.generation + 1}</div>
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:1800px; height:1200px; transform:translate(${session.panX}px, ${session.panY}px) scale(${session.zoom}); transform-origin:0 0;">
      ${items}
    </div>
  `;
});

CodexDiagramPresenter.registerKind('web', '🌐 Мережа зв’язків', (session) => {
  const visibleNodes = CodexDiagramCore.getVisibleNodes(session);
  const visibleSet = new Set(visibleNodes.map(n => n.id));
  const posMap = new Map(visibleNodes.map(n => [n.id, n]));

  const lines = session.edges
    .filter(e => visibleSet.has(e.source) && visibleSet.has(e.target))
    .map(e => {
      const a = posMap.get(e.source);
      const b = posMap.get(e.target);
      return `<line x1="${a.x + 70}" y1="${a.y + 22}" x2="${b.x + 70}" y2="${b.y + 22}" stroke="#805ad5" stroke-width="1.8" />`;
    }).join('');

  const items = visibleNodes.map(n => {
    const isSel = session.selectedIds.has(n.id);
    return `
      <div data-diagram-node-id="${escapeHtml(n.id)}"
           style="position:absolute; left:${n.x}px; top:${n.y}px; width:150px; padding:0.45rem 0.65rem; border-radius:10px; cursor:grab; user-select:none;
                  background:var(--bg-subtle); border:2px solid ${isSel ? 'var(--accent)' : '#805ad5'};">
        <strong style="font-size:0.82rem;">${escapeHtml(n.title || n.id)}</strong>
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:1800px; height:1200px; transform:translate(${session.panX}px, ${session.panY}px) scale(${session.zoom}); transform-origin:0 0;">
      <svg width="1800" height="1200" style="position:absolute; inset:0; pointer-events:none;">${lines}</svg>
      ${items}
    </div>
  `;
});