/* Transfert fiable des fichiers vers le bucket privé de l'observatoire.
   Utilise l'upload standard pour les petits fichiers et TUS pour > 6 Mo. */
window.uploadObservatoireFile = async function(db, file, onProgress) {
  const bucket = "observatoire-prive";
  const path = file.name;
  if (file.size <= 6 * 1024 * 1024) {
    const { data, error } = await db.storage.from(bucket).upload(path, file, {
      upsert: true,
      contentType: file.type || "application/octet-stream",
      cacheControl: "3600"
    });
    if (error) throw error;
    if (onProgress) onProgress(100);
    return data;
  }
  if (!window.tus || !window.tus.Upload) {
    throw new Error("Le module de transfert volumineux n'a pas été chargé. Actualisez la page.");
  }
  const { data: sessionData, error: sessionError } = await db.auth.getSession();
  if (sessionError) throw sessionError;
  const session = sessionData && sessionData.session;
  if (!session || !session.access_token) throw new Error("Session expirée. Reconnectez-vous.");
  const projectRef = new URL(window.OBSERVATOIRE_SUPABASE.url).hostname.split(".")[0];
  return await new Promise((resolve, reject) => {
    const upload = new window.tus.Upload(file, {
      endpoint: "https://" + projectRef + ".storage.supabase.co/storage/v1/upload/resumable",
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: {
        authorization: "Bearer " + session.access_token,
        apikey: window.OBSERVATOIRE_SUPABASE.anonKey,
        "x-upsert": "true"
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: {
        bucketName: bucket,
        objectName: path,
        contentType: file.type || "application/octet-stream",
        cacheControl: "3600"
      },
      onError: reject,
      onProgress: function(uploaded, total) {
        if (onProgress) onProgress(Math.round(uploaded / total * 100));
      },
      onSuccess: function() {
        resolve({ path: path });
      }
    });
    upload.findPreviousUploads().then(function(previous) {
      if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
      upload.start();
    }).catch(reject);
  });
};
