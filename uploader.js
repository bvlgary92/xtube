import { ref, uploadBytesResumable, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";
import { APP_CONFIG } from "./config.js";

export function uploadVideoFile({ storage, userId, file, onProgress }) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Выберите видеофайл."));
    if (!file.type.startsWith("video/")) {
      return reject(new Error("Поддерживаются только видеофайлы (например, MP4, WebM)."));
    }

    const maxBytes = APP_CONFIG.maxFileSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      return reject(new Error(`Файл больше ${APP_CONFIG.maxFileSizeMb} МБ.`));
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `videos/${userId}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file);

    task.on(
      "state_changed",
      (snap) => {
        const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
        if (onProgress) onProgress(pct);
      },
      (err) => reject(err),
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        resolve({ videoUrl: url, storagePath: path });
      }
    );
  });
}