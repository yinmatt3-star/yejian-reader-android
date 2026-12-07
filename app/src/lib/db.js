const DB_NAME = 'yejian-reader';
const DB_VERSION = 1;

let dbPromise = null;

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function openDatabase() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('books')) {
        db.createObjectStore('books', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('contents')) {
        db.createObjectStore('contents', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

export async function getAllBooks() {
  const db = await openDatabase();
  const tx = db.transaction('books', 'readonly');
  const result = await requestToPromise(tx.objectStore('books').getAll());
  return result.sort((a, b) => (b.lastOpenedAt || b.addedAt || 0) - (a.lastOpenedAt || a.addedAt || 0));
}

export async function getBook(id) {
  const db = await openDatabase();
  const tx = db.transaction('books', 'readonly');
  return requestToPromise(tx.objectStore('books').get(id));
}

export async function getContent(id) {
  const db = await openDatabase();
  const tx = db.transaction('contents', 'readonly');
  return requestToPromise(tx.objectStore('contents').get(id));
}

export async function putBook(book) {
  if (!book?.id) return;
  const db = await openDatabase();
  const tx = db.transaction('books', 'readwrite');
  tx.objectStore('books').put(book);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function putContent(id, content) {
  const db = await openDatabase();
  const tx = db.transaction('contents', 'readwrite');
  tx.objectStore('contents').put({ id, ...content });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveImportedBook(meta, content) {
  const db = await openDatabase();
  const tx = db.transaction(['books', 'contents'], 'readwrite');
  tx.objectStore('books').put(meta);
  tx.objectStore('contents').put({ id: meta.id, ...content });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteImportedBook(id) {
  const db = await openDatabase();
  const tx = db.transaction(['books', 'contents'], 'readwrite');
  tx.objectStore('books').delete(id);
  tx.objectStore('contents').delete(id);
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getMeta(key) {
  const db = await openDatabase();
  const tx = db.transaction('meta', 'readonly');
  const result = await requestToPromise(tx.objectStore('meta').get(key));
  return result?.value;
}

export async function setMeta(key, value) {
  const db = await openDatabase();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// 本地书库被异常退出写坏时，直接删库重建（旧数据已无法读取，只能从示例书库恢复）
export async function resetDatabase() {
  try {
    const existing = await openDatabase().catch(() => null);
    existing?.close?.();
  } catch {
    /* 打不开也继续删 */
  }
  dbPromise = null;
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => resolve();
  });
}

export async function seedLibrary(seedBooks, seedVersion = 1) {
  const current = await getMeta('seedVersion');
  const books = await getAllBooks();
  if (current === seedVersion && books.length) return books;
  if (current && current !== seedVersion) {
    // Keep user data; only add missing sample books from newer seeds.
  }
  const existing = new Set(books.map((book) => book.id));
  const db = await openDatabase();
  const tx = db.transaction(['books', 'contents', 'meta'], 'readwrite');
  for (const sample of seedBooks) {
    if (existing.has(sample.meta.id)) continue;
    tx.objectStore('books').put(sample.meta);
    tx.objectStore('contents').put({ id: sample.meta.id, ...sample.content });
  }
  tx.objectStore('meta').put({ key: 'seedVersion', value: seedVersion });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  return getAllBooks();
}
