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

export async function loadKnowledgeFile(id: number): Promise<File> {
  const database = await openDatabase();
  try {
    return await new Promise<File>((resolve, reject) => {
      const request = database.transaction("files").objectStore("files").get(id);
      request.onsuccess = () => {
        const record: StoredFile | undefined = request.result;
        if (record) resolve(record.file);
        else reject(new Error("Ранее добавленный файл не найден."));
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}
