type StoredFile = { id: number; file: File };

export type KnowledgeFile = { id: number; name: string };

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("kerno-knowledge", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("files", { keyPath: "id", autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listKnowledgeFiles() {
  const database = await openDatabase();
  try {
    return await new Promise<KnowledgeFile[]>((resolve, reject) => {
      const transaction = database.transaction("files");
      const request = transaction.objectStore("files").getAll();
      transaction.onabort = () => reject(transaction.error);
      transaction.oncomplete = () => {
        const records: StoredFile[] = request.result;
        resolve(records.reverse().map(({ id, file }) => ({ id, name: file.name })));
      };
    });
  } finally {
    database.close();
  }
}

export async function saveKnowledgeFiles(files: File[]) {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("files", "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      const store = transaction.objectStore("files");
      for (const file of files) store.add({ file });
    });
  } finally {
    database.close();
  }
}
