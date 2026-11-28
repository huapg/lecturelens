(function (root) {
  'use strict';
  const DB_NAME = 'lecturelens';
  const DB_VERSION = 2;
  const STORE_NAME = 'kv';
  const ASSET_STORE = 'assets';
  const STATE_KEY = 'state';
  let dbPromise = null;
  let writeQueue = Promise.resolve();
  const assetUrls = new Map();

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(new Error('当前浏览器不支持 IndexedDB'));
      const request = root.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        if (!db.objectStoreNames.contains(ASSET_STORE)) {
          const assets = db.createObjectStore(ASSET_STORE, { keyPath: 'id' });
          assets.createIndex('noteId', 'noteId', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('无法打开本地数据库'));
      request.onblocked = () => reject(new Error('本地数据库被其他标签页阻塞，请关闭其他标签页后重试'));
    });
  }

  function getDatabase() {
    if (!dbPromise) {
      dbPromise = openDatabase().catch(error => {
        dbPromise = null;
        throw error;
      });
    }
    return dbPromise;
  }

  function cloneState(state) {
    if (typeof root.structuredClone === 'function') return root.structuredClone(state);
    return JSON.parse(JSON.stringify(state));
  }

  function isImageDataUrl(value) {
    return /^data:image\/(jpeg|png|webp);base64,/i.test(value || '');
  }

  function dataUrlToBlob(dataUrl) {
    return fetch(dataUrl).then(response => {
      if (!response.ok) throw new Error('图片数据转换失败');
      return response.blob();
    });
  }

  async function prepareState(input) {
    const state = cloneState(input);
    const assets = [];
    for (const note of state.notes) {
      if (!note.image) continue;
      if (!isImageDataUrl(note.image)) {
        delete note.image;
        continue;
      }
      const blob = await dataUrlToBlob(note.image);
      const id = note.assetId || `asset_${note.id}`;
      assets.push({ id, noteId: note.id, blob, mime: blob.type, createdAt: new Date().toISOString() });
      note.assetId = id;
      delete note.image;
    }
    return { state, assets };
  }

  function readState() {
    return getDatabase().then(db => new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(STATE_KEY);
      request.onsuccess = () => resolve(request.result ? request.result.value : null);
      request.onerror = () => reject(request.error || new Error('读取本地笔记失败'));
    }));
  }

  function commitState(state, assets = []) {
    return getDatabase().then(db => new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_NAME, ASSET_STORE], 'readwrite');
      const assetStore = transaction.objectStore(ASSET_STORE);
      assets.forEach(asset => assetStore.put(asset));
      transaction.objectStore(STORE_NAME).put({
        key: STATE_KEY,
        value: state,
        updatedAt: new Date().toISOString()
      }, STATE_KEY);
      transaction.oncomplete = () => resolve({ ok: true, state });
      transaction.onerror = () => reject(transaction.error || new Error('保存本地笔记失败'));
      transaction.onabort = () => reject(transaction.error || new Error('保存本地笔记被中止'));
    }));
  }

  function normalizeState(saved) {
    const D = root.LectureLens;
    return {
      ...D.emptyState(),
      ...saved,
      notes: saved.notes.map(note => D.newNote(note))
    };
  }

  async function loadState() {
    await writeQueue;
    const saved = await readState();
    if (saved && Array.isArray(saved.notes)) {
      const prepared = await prepareState(saved);
      if (prepared.assets.length) await commitState(prepared.state, prepared.assets);
      return normalizeState(prepared.state);
    }
    const legacy = root.LectureLens.loadState();
    if (root.localStorage.getItem(root.LectureLens.STORAGE_KEY)) {
      const prepared = await prepareState(legacy);
      await commitState(prepared.state, prepared.assets);
      return normalizeState(prepared.state);
    }
    return legacy;
  }

  function saveState(state) {
    const result = writeQueue.then(async () => {
      const prepared = await prepareState(state);
      return commitState(prepared.state, prepared.assets);
    });
    writeQueue = result.catch(() => {});
    return result;
  }

  function getAssetRecord(id) {
    return getDatabase().then(db => new Promise((resolve, reject) => {
      const transaction = db.transaction(ASSET_STORE, 'readonly');
      const request = transaction.objectStore(ASSET_STORE).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('读取图片失败'));
    }));
  }

  async function getAssetBlob(id) {
    const record = await getAssetRecord(id);
    if (!record) throw new Error('本地图片不存在');
    return record.blob;
  }

  async function getAssetUrl(id) {
    if (assetUrls.has(id)) return assetUrls.get(id);
    const blob = await getAssetBlob(id);
    const url = root.URL.createObjectURL(blob);
    assetUrls.set(id, url);
    return url;
  }

  function getAssetDataUrl(id) {
    return getAssetBlob(id).then(blob => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error('图片读取失败'));
      reader.readAsDataURL(blob);
    }));
  }

  function deleteAsset(id) {
    if (!id) return Promise.resolve();
    const cached = assetUrls.get(id);
    if (cached) {
      root.URL.revokeObjectURL(cached);
      assetUrls.delete(id);
    }
    return getDatabase().then(db => new Promise((resolve, reject) => {
      const transaction = db.transaction(ASSET_STORE, 'readwrite');
      transaction.objectStore(ASSET_STORE).delete(id);
      transaction.oncomplete = () => resolve({ ok: true });
      transaction.onerror = () => reject(transaction.error || new Error('删除图片失败'));
      transaction.onabort = () => reject(transaction.error || new Error('删除图片被中止'));
    }));
  }

  function copyAsset(sourceId, targetId, noteId) {
    return getDatabase().then(db => new Promise((resolve, reject) => {
      const transaction = db.transaction(ASSET_STORE, 'readwrite');
      const store = transaction.objectStore(ASSET_STORE);
      const request = store.get(sourceId);
      request.onsuccess = () => {
        if (!request.result) return reject(new Error('原图片不存在'));
        const { blob, mime } = request.result;
        store.put({ id: targetId, noteId, blob, mime, createdAt: new Date().toISOString() });
      };
      request.onerror = () => reject(request.error || new Error('复制图片失败'));
      transaction.oncomplete = () => resolve({ ok: true, id: targetId });
      transaction.onerror = () => reject(transaction.error || new Error('复制图片失败'));
      transaction.onabort = () => reject(transaction.error || new Error('复制图片被中止'));
    }));
  }

  const api = {
    DB_NAME, DB_VERSION, loadState, saveState,
    getAssetBlob, getAssetUrl, getAssetDataUrl, deleteAsset, copyAsset
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LectureLensStorage = api;
})(typeof window !== 'undefined' ? window : globalThis);
