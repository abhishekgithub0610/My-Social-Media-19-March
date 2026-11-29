type CoverRecord = { file: File };

function requestCover<T>(
  mode: IDBTransactionMode,
  apply: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("blog-editor", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("covers");
    open.onerror = () => reject(open.error);
    open.onblocked = () => reject(new Error("Draft cover storage is busy."));

    open.onsuccess = () => {
      const db = open.result;
      try {
        const transaction = db.transaction("covers", mode);
        const request = apply(transaction.objectStore("covers"));
        transaction.oncomplete = () => { db.close(); resolve(request.result); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      } catch (error) {
        db.close();
        reject(error);
      }
    };
  });
}

export async function readDraftCover(key: string) {
  const record = await requestCover<CoverRecord | undefined>("readonly", (store) => store.get(key));
  return record?.file;
}

export async function writeDraftCover(key: string, file?: File) {
  if (file) await requestCover("readwrite", (store) => store.put({ file }, key));
  else await requestCover("readwrite", (store) => store.delete(key));
}
