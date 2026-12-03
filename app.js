import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, writeBatch,
  query, orderBy, onSnapshot, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// ====== firebaseConfig ======
const firebaseConfig = {
  apiKey: 'AIzaSyAtsAuBa6X20MuzTLzWkEADnKPv6VosEYU',
  authDomain: 'coffee-9a1f8.firebaseapp.com',
  databaseURL: 'https://coffee-9a1f8-default-rtdb.firebaseio.com',
  projectId: 'coffee-9a1f8',
  storageBucket: 'coffee-9a1f8.firebasestorage.app',
  messagingSenderId: '2316025268',
  appId: '1:2316025268:web:62100ecee836a6c450c6e1',
  measurementId: 'G-L9QQGQM6BC'
};
// ============================

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const icon = (cls) => el('i', 'bi ' + cls);

function iconBtn(action, iconCls, title, key = 'action') {
  const b = el('button', 'btn-icon');
  b.type = 'button';
  b.dataset[key] = action;
  b.title = title;
  b.append(icon(iconCls));
  return b;
}

// ---------- Theme ----------
const root = document.documentElement;
function paintThemeIcon() {
  const dark = root.getAttribute('data-bs-theme') === 'dark';
  $('themeBtn').firstElementChild.className = 'bi ' + (dark ? 'bi-sun' : 'bi-moon');
}
$('themeBtn').addEventListener('click', () => {
  const next = root.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-bs-theme', next);
  localStorage.setItem('theme', next);
  paintThemeIcon();
});
paintThemeIcon();

// ---------- Thông báo ----------
let toastTimer;
function flash(text, isError = false) {
  const t = $('toast');
  t.firstElementChild.className = 'bi ' + (isError ? 'bi-exclamation-circle-fill' : 'bi-check-circle-fill');
  t.lastElementChild.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), isError ? 3500 : 2200);
}

// ---------- Firebase ----------
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const linksCol = collection(db, 'links');
const foldersCol = collection(db, 'folders');
const linkRef = (id) => doc(db, 'links', id);
const folderRef = (id) => doc(db, 'folders', id);

let links = [];
let folders = [];
let activeFolder = localStorage.getItem('folder') || ''; // '' = Tất cả
const expanded = new Set(JSON.parse(localStorage.getItem('expanded') || '[]'));
const loaded = { links: false, folders: false };

function onLoaded(key) {
  loaded[key] = true;
  if (loaded.links && loaded.folders && $('main').classList.contains('d-none')) {
    $('loading').classList.add('d-none');
    $('main').classList.remove('d-none');
  }
}
const onError = (err) => { $('loading').textContent = 'Lỗi tải dữ liệu: ' + err.message; };

onSnapshot(query(linksCol, orderBy('createdAt', 'desc')), (snap) => {
  links = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  onLoaded('links');
  render();
}, onError);

onSnapshot(query(foldersCol, orderBy('name')), (snap) => {
  folders = snap.docs.map((d) => ({ id: d.id, parentId: '', ...d.data() }));
  if (activeFolder && !getFolder(activeFolder)) activeFolder = '';
  onLoaded('folders');
  render();
}, onError);

// ---------- Tiện ích thư mục ----------
const getFolder = (id) => folders.find((f) => f.id === id);
const orderOf = (f) => (typeof f.order === 'number' ? f.order : Number.MAX_SAFE_INTEGER);
const childrenOf = (pid) => folders
  .filter((f) => (f.parentId || '') === pid)
  .sort((a, b) => orderOf(a) - orderOf(b) || a.name.localeCompare(b.name, 'vi'));

// Đường dẫn từ gốc tới thư mục: [cha, ..., chính nó]
function pathOf(id) {
  const out = [];
  let f = getFolder(id);
  for (let guard = 0; f && guard < 100; guard++) {
    out.unshift(f);
    f = getFolder(f.parentId);
  }
  return out;
}
const pathName = (id) => pathOf(id).map((f) => f.name).join(' / ');

// a có nằm bên trong (hoặc là) b không?
const isInside = (a, b) => pathOf(a).some((f) => f.id === b);

function setActive(id) {
  if (id !== activeFolder) page = 1;
  activeFolder = id;
  localStorage.setItem('folder', id);
  // mở các thư mục cha để thấy thư mục đang chọn
  pathOf(id).slice(0, -1).forEach((f) => expanded.add(f.id));
  saveExpanded();
  render();
}
function saveExpanded() {
  localStorage.setItem('expanded', JSON.stringify([...expanded]));
}
function toggleExpand(id) {
  expanded.has(id) ? expanded.delete(id) : expanded.add(id);
  saveExpanded();
  renderTree();
}

// ---------- Thao tác thư mục ----------
async function createFolder(parentId) {
  const name = prompt(parentId ? `Thư mục con trong "${getFolder(parentId)?.name}":` : 'Tên thư mục mới:')?.trim();
  if (!name) return;
  const ref = await addDoc(foldersCol, { name, parentId, order: Date.now(), createdAt: serverTimestamp() });
  if (parentId) expanded.add(parentId);
  setActive(ref.id);
}

async function renameFolder(id) {
  const f = getFolder(id);
  const name = prompt('Đổi tên thư mục:', f.name)?.trim();
  if (!name || name === f.name) return;
  await updateDoc(folderRef(id), { name });
}

async function removeFolder(id) {
  const f = getFolder(id);
  const subFolders = folders.filter((x) => x.parentId === id);
  const subLinks = links.filter((l) => l.folderId === id);
  const parent = f.parentId || '';
  const where = parent ? `"${getFolder(parent)?.name}"` : 'ngoài cùng';
  const note = subFolders.length || subLinks.length
    ? `${subFolders.length} thư mục con và ${subLinks.length} link bên trong sẽ được chuyển lên ${where} (không bị xóa).`
    : 'Thư mục đang trống.';
  if (!(await askConfirm({ title: 'Xóa thư mục?', name: f.name, note }))) return;

  const batch = writeBatch(db);
  subFolders.forEach((x) => batch.update(folderRef(x.id), { parentId: parent }));
  subLinks.forEach((l) => batch.update(linkRef(l.id), { folderId: parent }));
  batch.delete(folderRef(id));
  await batch.commit();
  expanded.delete(id);
  saveExpanded();
  if (activeFolder === id || isInside(activeFolder, id)) setActive(parent);
  flash('Đã xóa thư mục.');
}

async function moveLink(linkId, folderId) {
  const l = links.find((x) => x.id === linkId);
  if (!l || (l.folderId || '') === folderId) return;
  await updateDoc(linkRef(linkId), { folderId });
  flash(`Đã chuyển vào ${folderId ? '"' + getFolder(folderId)?.name + '"' : 'Tất cả'}.`);
}

function canMoveFolder(id, targetId) {
  const f = getFolder(id);
  if (!f || id === targetId) return false;
  if ((f.parentId || '') === targetId) return false;
  if (targetId && isInside(targetId, id)) return false; // không thả vào chính thư mục con của nó
  return true;
}

// Có đặt được thư mục id vào trong parentId không (không vào chính nó / thư mục con của nó)
function canPlaceFolder(id, parentId) {
  if (!getFolder(id)) return false;
  return !(parentId && (parentId === id || isInside(parentId, id)));
}

// Đặt thư mục id ngay trước / sau thư mục targetId (cùng cấp với targetId)
async function reorderFolder(id, targetId, pos) {
  const target = getFolder(targetId);
  if (!target || id === targetId) return;
  const parentId = target.parentId || '';
  if (!canPlaceFolder(id, parentId)) return;

  const siblings = childrenOf(parentId).filter((f) => f.id !== id);
  const idx = siblings.findIndex((f) => f.id === targetId) + (pos === 'after' ? 1 : 0);
  siblings.splice(idx, 0, getFolder(id));

  const batch = writeBatch(db);
  siblings.forEach((f, i) => {
    const data = { order: (i + 1) * 10 };
    if (f.id === id) data.parentId = parentId;
    if (f.order !== data.order || f.id === id) batch.update(folderRef(f.id), data);
  });
  await batch.commit();
}

async function moveFolder(id, targetId) {
  if (!canMoveFolder(id, targetId)) return;
  await updateDoc(folderRef(id), { parentId: targetId, order: Date.now() });
  if (targetId) { expanded.add(targetId); saveExpanded(); }
  flash('Đã chuyển thư mục.');
}

// ---------- Modal xác nhận xóa (phải gõ đúng mã 3 số) ----------
let confirmModal = null;
let confirmResolve = null;
let confirmCode = '';

function askConfirm({ title, name, note = '', okText = 'Xóa' }) {
  confirmModal ??= new bootstrap.Modal($('confirmModal'));
  confirmCode = String(Math.floor(100 + Math.random() * 900));
  $('confirmTitle').textContent = title;
  $('confirmName').textContent = name;
  $('confirmNote').textContent = note;
  $('confirmOk').textContent = okText;
  $('confirmCode').textContent = confirmCode;
  $('confirmInput').value = '';
  $('confirmInput').classList.remove('is-valid', 'is-invalid');
  $('confirmOk').disabled = true;
  confirmResolve?.(false);
  confirmModal.show();
  return new Promise((resolve) => { confirmResolve = resolve; });
}

function settleConfirm(value) {
  confirmResolve?.(value);
  confirmResolve = null;
}

function confirmOk() {
  if ($('confirmInput').value !== confirmCode) return;
  settleConfirm(true);
  confirmModal.hide();
}

$('confirmInput').addEventListener('input', () => {
  const inp = $('confirmInput');
  inp.value = inp.value.replace(/\D/g, '').slice(0, 3); // chỉ cho số
  const ok = inp.value === confirmCode;
  $('confirmOk').disabled = !ok;
  inp.classList.toggle('is-valid', ok);
  inp.classList.toggle('is-invalid', inp.value.length === 3 && !ok);
});
$('confirmInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); confirmOk(); }
});
// Không cho dán / kéo thả vào ô nhập, không cho copy mã
['paste', 'drop'].forEach((ev) =>
  $('confirmInput').addEventListener(ev, (e) => e.preventDefault()));
['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach((ev) =>
  $('confirmCode').addEventListener(ev, (e) => e.preventDefault()));

$('confirmOk').addEventListener('click', confirmOk);
$('confirmModal').addEventListener('hidden.bs.modal', () => settleConfirm(false));
$('confirmModal').addEventListener('shown.bs.modal', () => $('confirmInput').focus());

const run = (fn) => fn().catch((err) => flash('Lỗi: ' + err.message, true));

$('newRootBtn').addEventListener('click', () => run(() => createFolder('')));

// ---------- Cây thư mục ----------
function makeNode(id, name, depth, { iconCls, hasKids = false, count = 0 }) {
  const n = el('div', 'node' + (activeFolder === id ? ' active' : ''));
  n.dataset.id = id;
  n.style.paddingLeft = (8 + depth * 16) + 'px';
  if (id) n.draggable = true;

  const chev = el('span', 'chev');
  if (hasKids) chev.append(icon(expanded.has(id) ? 'bi-chevron-down' : 'bi-chevron-right'));
  const tools = el('span', 'tools');
  if (id) {
    if (getFolder(id)?.parentId) {
      tools.append(iconBtn('up', 'bi-arrow-up-left', 'Chuyển lên một cấp', 'act'));
    }
    tools.append(
      iconBtn('sub', 'bi-folder-plus', 'Thư mục con', 'act'),
      iconBtn('rename', 'bi-pencil', 'Đổi tên', 'act'),
      iconBtn('remove', 'bi-trash', 'Xóa thư mục', 'act')
    );
  }
  n.append(chev, icon(iconCls), el('span', 'name', name), el('span', 'count', count || ''), tools);
  return n;
}

function renderTree() {
  const tree = $('tree');
  tree.replaceChildren(
    makeNode('', 'Tất cả', 0, { iconCls: 'bi-collection', count: links.length })
  );

  const walk = (pid, depth) => {
    for (const f of childrenOf(pid)) {
      const kids = childrenOf(f.id).length > 0;
      const open = expanded.has(f.id);
      tree.append(makeNode(f.id, f.name, depth, {
        iconCls: open && kids ? 'bi-folder2-open' : 'bi-folder',
        hasKids: kids,
        count: links.filter((l) => l.folderId === f.id).length
      }));
      if (kids && open) walk(f.id, depth + 1);
    }
  };
  walk('', 0);
}

$('tree').addEventListener('click', (e) => {
  const node = e.target.closest('.node');
  if (!node) return;
  const id = node.dataset.id;
  const tool = e.target.closest('button[data-act]');

  if (tool) {
    const act = tool.dataset.act;
    if (act === 'sub') run(() => createFolder(id));
    if (act === 'rename') run(() => renameFolder(id));
    if (act === 'remove') run(() => removeFolder(id));
    if (act === 'up') run(() => moveFolder(id, getFolder(getFolder(id).parentId)?.parentId || ''));
    return;
  }
  if (e.target.closest('.chev') && childrenOf(id).length) return toggleExpand(id);

  // Bấm vào thư mục đang chọn thì đóng/mở, giống VS Code
  if (id && id === activeFolder && childrenOf(id).length) return toggleExpand(id);
  if (id) expanded.add(id);
  setActive(id);
});

// ---------- Kéo thả ----------
// drag = { type: 'link' | 'folder', id }
let drag = null;
let hoverTimer = null;
let hoverId = null;

const isExternalUrl = (e) => !drag && e.dataTransfer.types.includes('text/uri-list');

let dropPos = 'inside'; // 'before' | 'inside' | 'after'

function clearDropMarks() {
  document.querySelectorAll('.drop, .drop-before, .drop-after')
    .forEach((x) => x.classList.remove('drop', 'drop-before', 'drop-after'));
  clearTimeout(hoverTimer);
  hoverId = null;
}
function endDrag() {
  drag = null;
  document.body.classList.remove('dragging-folder');
  clearDropMarks();
  document.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging'));
}
document.addEventListener('dragend', endDrag);
// Phòng khi phần tử đang kéo bị vẽ lại nên không nhận được dragend: chuột di chuyển lại = đã kết thúc kéo
window.addEventListener('mousemove', (e) => { if (drag && e.buttons === 0) endDrag(); });

function canDropOnFolder(targetId, pos = 'inside') {
  if (!drag) return pos === 'inside'; // link kéo từ trình duyệt vào
  if (drag.type === 'link') return pos === 'inside';
  if (pos === 'inside') return canMoveFolder(drag.id, targetId);
  const t = getFolder(targetId);
  return !!t && targetId !== drag.id && canPlaceFolder(drag.id, t.parentId || '');
}

// Kéo thư mục: 30% trên = đặt trước, 30% dưới = đặt sau, giữa = cho vào trong
function zoneOf(e, node) {
  if (drag?.type !== 'folder' || !node.dataset.id) return 'inside';
  const r = node.getBoundingClientRect();
  const y = (e.clientY - r.top) / r.height;
  return y < 0.3 ? 'before' : y > 0.7 ? 'after' : 'inside';
}

// Bắt đầu kéo link
$('list').addEventListener('dragstart', (e) => {
  const row = e.target.closest('.item');
  if (!row) return;
  drag = { type: 'link', id: row.dataset.id };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('application/x-link', row.dataset.id);
  row.classList.add('dragging');
});

// Bắt đầu kéo thư mục
$('tree').addEventListener('dragstart', (e) => {
  const node = e.target.closest('.node');
  if (!node || !node.dataset.id) return;
  drag = { type: 'folder', id: node.dataset.id };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('application/x-folder', node.dataset.id);
  node.classList.add('dragging');
  if (getFolder(drag.id)?.parentId) document.body.classList.add('dragging-folder');
});

$('tree').addEventListener('dragover', (e) => {
  const node = e.target.closest('.node');
  if (!node || !(drag || isExternalUrl(e))) return;
  const id = node.dataset.id;
  let pos = zoneOf(e, node);
  if (!canDropOnFolder(id, pos)) {
    // vùng giữa không hợp lệ (vd: đã là thư mục cha) → vẫn cho đặt trước/sau
    if (pos !== 'inside') return;
    return clearDropMarks();
  }

  e.preventDefault();
  e.dataTransfer.dropEffect = drag ? 'move' : 'copy';
  const cls = pos === 'inside' ? 'drop' : 'drop-' + pos;
  if (!node.classList.contains(cls)) {
    clearDropMarks();
    node.classList.add(cls);
  }
  dropPos = pos;
  if (pos !== 'inside') return; // đang đổi thứ tự thì không tự mở thư mục
  // Giữ chuột trên thư mục đang đóng một lúc thì tự mở ra
  if (id && hoverId !== id) {
    hoverId = id;
    clearTimeout(hoverTimer);
    if (!expanded.has(id) && childrenOf(id).length) {
      hoverTimer = setTimeout(() => {
        expanded.add(id);
        saveExpanded();
        renderTree();
        document.querySelector(`.node[data-id="${CSS.escape(id)}"]`)?.classList.add('drop');
      }, 700);
    }
  }
});

$('tree').addEventListener('dragleave', (e) => {
  const node = e.target.closest('.node');
  if (node && !node.contains(e.relatedTarget)) {
    node.classList.remove('drop', 'drop-before', 'drop-after');
    if (hoverId === node.dataset.id) { clearTimeout(hoverTimer); hoverId = null; }
  }
});

$('tree').addEventListener('drop', (e) => {
  const node = e.target.closest('.node');
  if (!node) return;
  e.preventDefault();
  const target = node.dataset.id;
  const d = drag;
  const pos = dropPos;
  const url = !d && readDroppedUrl(e);
  endDrag();

  if (d?.type === 'link') run(() => moveLink(d.id, target));
  else if (d?.type === 'folder' && pos !== 'inside') run(() => reorderFolder(d.id, target, pos));
  else if (d?.type === 'folder') run(() => moveFolder(d.id, target));
  else if (url) run(() => addLink(url, '', target));
});

// Thả link từ trình duyệt vào vùng danh sách → lưu vào thư mục đang chọn
$('listPanel').addEventListener('dragover', (e) => {
  if (!isExternalUrl(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  $('listPanel').classList.add('drop');
});
$('listPanel').addEventListener('dragleave', (e) => {
  if (!$('listPanel').contains(e.relatedTarget)) $('listPanel').classList.remove('drop');
});
$('listPanel').addEventListener('drop', (e) => {
  if (drag) return;
  e.preventDefault();
  const url = readDroppedUrl(e);
  endDrag();
  if (url) run(() => addLink(url, '', activeFolder));
});

// Thả thư mục vào vùng này (hoặc vào "Tất cả") để đưa ra ngoài cùng
$('rootDrop').addEventListener('dragover', (e) => {
  if (drag?.type !== 'folder' || !canMoveFolder(drag.id, '')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  $('rootDrop').classList.add('drop');
});
$('rootDrop').addEventListener('dragleave', (e) => {
  if (!$('rootDrop').contains(e.relatedTarget)) $('rootDrop').classList.remove('drop');
});
$('rootDrop').addEventListener('drop', (e) => {
  e.preventDefault();
  const d = drag;
  endDrag();
  if (d?.type === 'folder') run(() => moveFolder(d.id, ''));
});

function readDroppedUrl(e) {
  const raw = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '')
    .split('\n').map((s) => s.trim()).find((s) => s && !s.startsWith('#'));
  return raw ? normalizeUrl(raw) : null;
}

// ---------- Thêm link ----------
function normalizeUrl(raw) {
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    return u.hostname.includes('.') || u.hostname === 'localhost' ? u.href : null;
  } catch {
    return null;
  }
}

async function addLink(url, title, folderId) {
  await addDoc(linksCol, {
    url,
    title: title || new URL(url).hostname,
    folderId,
    createdAt: serverTimestamp()
  });
  flash(`Đã lưu${folderId ? ' vào "' + getFolder(folderId)?.name + '"' : ''}.`);
}

// ---------- Modal thêm / sửa ----------
const modal = new bootstrap.Modal($('linkModal'));
let editingId = null; // null = thêm mới

function fillFolderSelect(sel, selected) {
  sel.replaceChildren();
  const opt = (value, text) => {
    const o = el('option', null, text);
    o.value = value;
    o.selected = (selected || '') === value;
    return o;
  };
  sel.append(opt('', '(Không thư mục)'));
  const walk = (pid, depth) => childrenOf(pid).forEach((f) => {
    sel.append(opt(f.id, '\u00A0\u00A0\u00A0'.repeat(depth) + f.name));
    walk(f.id, depth + 1);
  });
  walk('', 0);
}

function openLinkModal(link = null, prefillUrl = '') {
  editingId = link?.id || null;
  $('linkModalTitle').textContent = link ? 'Sửa link' : 'Thêm link';
  $('saveBtn').textContent = link ? 'Lưu thay đổi' : 'Lưu';
  $('url').value = link?.url || prefillUrl;
  $('title').value = link?.title || '';
  $('url').classList.remove('is-invalid');
  $('urlError').textContent = '';
  fillFolderSelect($('folderSel'), link ? link.folderId : activeFolder);
  modal.show();
}

$('linkModal').addEventListener('shown.bs.modal', () => {
  const target = $('url').value ? $('title') : $('url');
  target.focus();
  target.select();
});

$('addBtn').addEventListener('click', () => openLinkModal());

$('linkForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = normalizeUrl($('url').value);
  if (!url) {
    $('url').classList.add('is-invalid');
    $('urlError').textContent = 'Link không hợp lệ.';
    $('url').focus();
    return;
  }
  const title = $('title').value.trim();
  const folderId = $('folderSel').value;
  const btn = $('saveBtn');
  btn.disabled = true;
  run(async () => {
    if (editingId) {
      await updateDoc(linkRef(editingId), { url, title: title || new URL(url).hostname, folderId });
      flash('Đã sửa.');
    } else {
      await addLink(url, title, folderId);
    }
    modal.hide();
  }).finally(() => { btn.disabled = false; });
});

$('url').addEventListener('input', () => {
  $('url').classList.remove('is-invalid');
  $('urlError').textContent = '';
});

// Phím tắt: N mở modal; dán (Ctrl+V) khi không gõ ở ô nào → mở modal với link đã điền sẵn
const isTyping = () => {
  const a = document.activeElement;
  return a && (a.matches('input, textarea, select, [contenteditable]') || document.body.classList.contains('modal-open'));
};
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !isTyping()) {
    e.preventDefault();
    $('search').focus();
    return;
  }
  if (e.key === 'Escape' && document.activeElement === $('search')) {
    $('search').value = '';
    $('search').blur();
    page = 1;
    renderList();
    return;
  }
  if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping()) {
    e.preventDefault();
    openLinkModal();
  }
});
document.addEventListener('paste', (e) => {
  if (isTyping()) return;
  const text = e.clipboardData.getData('text').trim();
  if (normalizeUrl(text)) {
    e.preventDefault();
    openLinkModal(null, text);
  }
});

// ---------- Tìm kiếm ----------
$('search').addEventListener('input', () => { page = 1; renderList(); });

// ---------- Render ----------
function render() {
  renderTree();
  renderList();
}

function fmtDate(ts) {
  if (!ts || !ts.toDate) return '';
  const d = ts.toDate();
  return String(d.getDate()).padStart(2, '0') + '/' +
    String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
}

// ---------- Icon cho từng link ----------
// Thử lần lượt: Google (tên miền đầy đủ) → Google (tên miền gốc) → DuckDuckGo → chữ cái đầu.
// Google trả về hình quả địa cầu 16px khi không có icon, nên xin 64px rồi coi ảnh <= 16px là "không có".
const iconCache = new Map(); // host -> url ảnh dùng được, hoặc null = dùng chữ cái

function baseDomain(host) {
  const p = host.split('.');
  const sld = p[p.length - 2];
  const n = p.length > 2 && /^(com|net|org|edu|gov|co|ac)$/.test(sld) ? 3 : 2; // vd: abc.com.vn
  return p.slice(-n).join('.');
}

function iconSources(host) {
  const g = (h) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=64`;
  const list = [g(host)];
  const base = baseDomain(host);
  if (base !== host) list.push(g(base));
  list.push(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`);
  return list;
}

function letterIcon(host, title) {
  const ch = (title || host || '?').trim().charAt(0).toUpperCase() || '?';
  let h = 0;
  for (const c of host || title || '') h = (h * 31 + c.charCodeAt(0)) % 360;
  const s = el('span', 'fav fav-letter', ch);
  s.style.background = `hsl(${h} 55% 45%)`;
  return s;
}

function faviconEl(host, title) {
  const tile = el('span', 'fav-tile');
  tile.append(faviconInner(host, title));
  return tile;
}

const isIp = (h) => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':');

function faviconInner(host, title) {
  if (!host || isIp(host)) return letterIcon(host, title);
  const cached = iconCache.get(host);
  if (cached === null) return letterIcon(host, title);

  const img = el('img', 'fav');
  img.alt = '';
  img.loading = 'lazy';
  img.draggable = false;
  img.referrerPolicy = 'no-referrer';

  if (cached) { img.src = cached; return img; }

  const sources = iconSources(host);
  let i = 0;
  const next = () => {
    if (++i < sources.length) img.src = sources[i];
    else { iconCache.set(host, null); img.replaceWith(letterIcon(host, title)); }
  };
  img.onerror = next;
  img.onload = () => {
    const isGoogle = img.src.startsWith('https://www.google.com/');
    if (isGoogle && img.naturalWidth <= 16) return next(); // quả địa cầu mặc định
    iconCache.set(host, img.src);
  };
  img.src = sources[0];
  return img;
}

// ---------- Phân trang ----------
const PAGE_SIZE = 10;
let page = 1;

function renderPager(total, pages, start) {
  const box = $('pager');
  box.replaceChildren();
  box.classList.toggle('d-none', pages <= 1);
  if (pages <= 1) return;

  // Các số trang cần hiện: 1 … (page-1) page (page+1) … pages
  const nums = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);

  const ul = el('ul', 'pagination m-0');
  const item = (label, target, { active = false, disabled = false, title = '' } = {}) => {
    const li = el('li', 'page-item' + (active ? ' active' : '') + (disabled ? ' disabled' : ''));
    const b = el('button', 'page-link');
    if (label === '‹' || label === '›') b.append(icon(label === '‹' ? 'bi-chevron-left' : 'bi-chevron-right'));
    else b.textContent = label;
    b.type = 'button';
    if (title) b.title = title;
    if (!disabled && !active) b.dataset.page = target;
    li.append(b);
    return li;
  };

  ul.append(item('‹', page - 1, { disabled: page === 1, title: 'Trang trước' }));
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) ul.append(item('…', 0, { disabled: true }));
    ul.append(item(String(n), n, { active: n === page }));
  });
  ul.append(item('›', page + 1, { disabled: page === pages, title: 'Trang sau' }));

  const info = el('span', 'info',
    `${start + 1}–${Math.min(start + PAGE_SIZE, total)} / ${total}`);
  box.append(info, ul);
}

$('pager').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-page]');
  if (!b) return;
  page = Number(b.dataset.page);
  renderList();
  $('listPanel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});

// Đường dẫn thư mục ở đầu bảng, bấm được để quay lên thư mục cha
function renderCrumb(q, count) {
  const c = $('crumb');
  c.replaceChildren();
  const path = pathOf(activeFolder);
  const segs = [{ id: '', name: 'Tất cả' }, ...path];
  segs.forEach((f, i) => {
    if (i > 0) c.append(icon('bi-chevron-right sep'));
    if (i === segs.length - 1) {
      c.append(el('span', 'current', f.name));
    } else {
      const b = el('button', null, f.name);
      b.type = 'button';
      b.dataset.id = f.id;
      c.append(b);
    }
  });
  $('countBadge').textContent = q ? `${count} kết quả` : `${count} link`;
}

$('crumb').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (b) setActive(b.dataset.id);
});

function renderList() {
  const q = $('search').value.trim().toLowerCase();
  let shown = activeFolder ? links.filter((l) => l.folderId === activeFolder) : links;
  if (q) {
    // Tìm theo tiêu đề, link và tên thư mục (gồm cả thư mục cha)
    shown = shown.filter((l) =>
      [l.title, l.url, l.folderId ? pathName(l.folderId) : '']
        .join(' ').toLowerCase().includes(q));
  }

  renderCrumb(q, shown.length);

  // Phân trang
  const total = shown.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  page = Math.min(Math.max(1, page), pages);
  const start = (page - 1) * PAGE_SIZE;
  renderPager(total, pages, start);

  const list = $('list');
  list.replaceChildren();

  for (const l of shown.slice(start, start + PAGE_SIZE)) {
    let host = '';
    try { host = new URL(l.url).hostname; } catch {}

    const row = el('div', 'item');
    row.dataset.id = l.id;
    row.draggable = true;

    const img = faviconEl(host, l.title);

    const body = el('div', 'flex-grow-1 min-w-0');
    const a = el('a', 'title d-block text-truncate', l.title || host);
    a.href = l.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.draggable = false; // kéo cả dòng, không kéo riêng thẻ <a>

    const meta = el('div', 'meta');
    // Hiện thư mục khi xem "Tất cả"
    if (!activeFolder && l.folderId && getFolder(l.folderId)) {
      const tag = el('span', 'folder-tag');
      tag.append(icon('bi-folder2'), el('span', null, getFolder(l.folderId).name));
      tag.title = pathName(l.folderId);
      meta.append(tag);
    }
    meta.append(el('span', 'text-truncate', host));
    body.append(a, meta);

    const date = el('span', 'date', fmtDate(l.createdAt));

    const actions = el('div', 'actions');
    const del = iconBtn('delete', 'bi-trash3', 'Xóa');
    del.classList.add('danger');
    actions.append(
      iconBtn('open', 'bi-box-arrow-up-right', 'Mở trong tab mới'),
      iconBtn('copy', 'bi-copy', 'Copy link'),
      iconBtn('move', 'bi-folder-symlink', 'Chuyển thư mục'),
      iconBtn('edit', 'bi-pencil', 'Sửa'),
      del
    );

    row.append(img, body, date, actions);
    list.append(row);
  }

  // Giữ chiều cao cố định bằng 1 trang đầy để thanh phân trang không bị nhảy ở trang cuối
  const first = list.firstElementChild;
  list.style.minHeight = pages > 1 && first ? first.offsetHeight * PAGE_SIZE + 'px' : '';

  $('empty').classList.toggle('d-none', shown.length > 0);
  $('empty').firstElementChild.className = 'bi ' + (q ? 'bi-search' : 'bi-link-45deg');
  $('empty').lastElementChild.textContent = q
    ? `Không tìm thấy link nào khớp "${$('search').value.trim()}".`
    : 'Chưa có link nào. Bấm "Thêm link", dán link (Ctrl+V) hoặc kéo link vào đây.';
}

// Ô chọn thư mục tại chỗ (dùng được trên điện thoại, nơi không kéo thả được)
function showMoveSelect(row, link) {
  const sel = el('select', 'form-select form-select-sm');
  fillFolderSelect(sel, link.folderId);

  row.querySelector('.date')?.remove();
  row.querySelector('.actions').replaceWith(sel);
  row.draggable = false;
  sel.focus();

  let done = false;
  sel.addEventListener('change', () => {
    done = true;
    run(() => moveLink(link.id, sel.value)).finally(renderList);
  });
  sel.addEventListener('blur', () => { if (!done) renderList(); });
}

// ---------- Copy / Chuyển / Sửa / Xóa ----------
$('list').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const row = btn.closest('.item');
  const link = links.find((l) => l.id === row.dataset.id);
  if (!link) return;

  run(async () => {
    switch (btn.dataset.action) {
      case 'open':
        window.open(link.url, '_blank', 'noopener');
        break;
      case 'copy':
        await navigator.clipboard.writeText(link.url);
        flash('Đã copy.');
        break;
      case 'move':
        if (!folders.length) return flash('Chưa có thư mục nào. Bấm biểu tượng thư mục + để tạo.', true);
        showMoveSelect(row, link);
        break;
      case 'edit':
        openLinkModal(link);
        break;
      case 'delete':
        if (!(await askConfirm({ title: 'Xóa link?', name: link.title, note: link.url }))) return;
        await deleteDoc(linkRef(link.id));
        flash('Đã xóa.');
        break;
    }
  });
});
